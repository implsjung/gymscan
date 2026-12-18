/**
 * Health Connect 전송 요청의 순서와 실패 대기열을 관리한다.
 * 네이티브 요청을 직렬화하고 저장 기록의 수정 버전까지 확인해 변경된 기록이 잘못 동기화 완료되는 일을 방지한다.
 */

import { getWorkoutSessionById, markWorkoutSessionHealthSynced } from '@/db/workout-repository';
import { readPreference, writePreference } from '@/db/preferences-store';
import { exportWorkoutToHealthConnect } from './health-sync';
import type { WorkoutSessionRecord } from '@/types/workout';
import type { HealthExportResult } from './types';

const key = 'gymscan.health-queue.v1';
type Pending = Record<string, string>;
let tail: Promise<unknown> = Promise.resolve();
let automaticRetry: Promise<number> | null = null;

/** 모든 대기열 변경과 네이티브 전송을 순서대로 실행한다. 이전 요청 실패가 다음 요청을 막지 않도록 내부 체인은 복구한다. */
function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = tail.then(operation);
  tail = result.catch(() => {});
  return result;
}

/** 로컬 기록 ID별 마지막 오류를 불러온다. 잘못된 형식의 데이터는 빈 대기열로 처리한다. */
export async function getPendingHealth(): Promise<Pending> {
  const raw = await readPreference(key);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([id, message]) => /^\d+$/.test(id) && typeof message === 'string'));
  } catch {
    return {};
  }
}

/**
 * 외부 전송 전에 대기 상태를 저장하고, 전송이 완료된 시점에도 로컬 수정 버전이 동일한지 검사한다.
 * 중간에 앱이 종료되거나 기록이 변경된 경우 다음 재시도에서 최신 데이터를 읽어 처리할 수 있다.
 */
async function attempt(session: WorkoutSessionRecord, request: boolean): Promise<HealthExportResult> {
  const pending = await getPendingHealth();
  pending[session.id] = '전송 대기';
  await writePreference(key, JSON.stringify(pending));
  const result = await exportWorkoutToHealthConnect(session, request);
  if (result.ok) {
    const synced = await markWorkoutSessionHealthSynced(session.id, result.recordId, result.syncedAt, session.updatedAt);
    if (!synced) {
      pending[session.id] = '운동 기록이 변경되어 재전송이 필요합니다.';
      await writePreference(key, JSON.stringify(pending));
      return { ok: false, reason: 'error', message: pending[session.id] };
    }
    delete pending[session.id];
  } else pending[session.id] = result.message;
  await writePreference(key, JSON.stringify(pending));
  return result;
}

/** 수동 전송은 대기열 차례가 왔을 때 최신 기록을 다시 조회하고 필요한 권한을 요청한다. */
export async function queueHealthExport(session: WorkoutSessionRecord): Promise<HealthExportResult> {
  return serialize(async () => {
    const latest = await getWorkoutSessionById(session.id);
    if (!latest) return { ok: false, reason: 'invalid_data', message: '삭제된 운동 기록은 전송할 수 없습니다.' };
    return attempt(latest, true);
  });
}

/**
 * 대기 중인 기록을 하나씩 다시 전송한다. 자동 재시도는 권한 창을 열지 않으며 중복 실행을 하나의 요청으로 합친다.
 * 이미 삭제된 로컬 기록은 대기열에서 정리하고 권한 또는 SDK 문제는 이후 사용자 조치를 기다린다.
 */
export async function retryPendingHealth(requestPermissions = false): Promise<number> {
  if (!requestPermissions && automaticRetry) return automaticRetry;
  const operation = serialize(async () => {
    let count = 0;
    const pending = await getPendingHealth();
    for (const id of Object.keys(pending)) {
      const session = await getWorkoutSessionById(Number(id));
      if (!session) {
        const latest = await getPendingHealth();
        delete latest[id];
        await writePreference(key, JSON.stringify(latest));
        continue;
      }
      const result = await attempt(session, requestPermissions);
      if (result.ok) count++;
      else if (result.reason === 'permission_denied' || result.reason === 'unavailable' || result.reason === 'update_required') break;
    }
    return count;
  });
  if (requestPermissions) return operation;
  automaticRetry = operation.finally(() => { automaticRetry = null; });
  return automaticRetry;
}
