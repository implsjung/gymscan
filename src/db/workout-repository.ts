/**
 * 웹에서 운동 기록을 브라우저 저장소에 보관하는 플랫폼별 구현이다.
 * 네이티브 저장소와 같은 CRUD 및 통계 조회 API를 제공하고 브라우저 저장소가 없는 환경에서는 메모리를 사용한다.
 */

import type { WorkoutSessionInput, WorkoutSessionRecord, WorkoutStatsRecord } from '../types/workout';

const STORAGE_KEY = 'gymscan.workout-sessions.v1';
let memoryStore: WorkoutSessionRecord[] = [];
let nextId = 1;
let isStoreInitialized = false;

/** 브라우저 저장소가 없는 렌더링 환경에서는 메모리 폴백을 사용한다. */
function getLocalStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined'
      ? null
      : globalThis.localStorage;
  } catch {
    return null;
  }
}

/** 웹 저장소는 최초 사용 시 한 번만 역직렬화한다. 이후 신규 기록 ID를 기존 최대 ID 다음 값으로 설정한다. */
function initializeStore(): void {
  if (isStoreInitialized) return;
  isStoreInitialized = true;

  const storage = getLocalStorage();
  if (!storage) return;

  try {
    const serialized = storage.getItem(STORAGE_KEY);
    if (!serialized) return;

    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed)) return;

    memoryStore = parsed as WorkoutSessionRecord[];
    nextId = memoryStore.reduce(
      (maxId, record) => Math.max(maxId, record.id + 1),
      1
    );
  } catch {
    memoryStore = [];
    nextId = 1;
  }
}

/** 변경된 메모리 기록을 브라우저 저장소에 기록하여 새로고침 후에도 복원할 수 있게 한다. */
function persistStore(): void {
  const storage = getLocalStorage();
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify(memoryStore));
}

/**
 * 웹 저장소에 새 운동 기록을 추가한다.
 */
export async function createWorkoutSession(
  input: WorkoutSessionInput
): Promise<WorkoutSessionRecord> {
  initializeStore();
  const now = new Date().toISOString();
  const record: WorkoutSessionRecord = {
    ...input,
    id: nextId++,
    memo: input.memo ?? null,
    healthConnectRecordId: null,
    healthSyncedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  memoryStore.unshift(record);
  persistStore();
  return record;
}

/**
 * 저장소에서 운동 일시 내림차순으로 기록 목록을 조회한다.
 */
export async function listWorkoutSessions(
  limit = 100,
  offset = 0
): Promise<WorkoutSessionRecord[]> {
  initializeStore();
  return [...memoryStore]
    .sort((a, b) => b.exercisedAt.localeCompare(a.exercisedAt))
    .slice(offset, offset + limit);
}

/** 저장된 전체 운동 기록 개수를 반환한다. */
export async function countWorkoutSessions(): Promise<number> {
  initializeStore();
  return memoryStore.length;
}

/** 운동 일시가 지정된 구간에 속하는 기록을 조회한다. */
export async function listWorkoutSessionsInRange(start: Date, end: Date): Promise<WorkoutSessionRecord[]> {
  initializeStore();
  const from = start.getTime();
  const to = end.getTime();
  return memoryStore.filter((record) => {
    const time = Date.parse(record.exercisedAt);
    return time >= from && time < to;
  }).sort((a, b) => Date.parse(b.exercisedAt) - Date.parse(a.exercisedAt));
}

/** 웹 저장소에서도 네이티브 통계 조회와 동일한 최소 데이터 구조를 제공한다. */
export async function listWorkoutStatsInRange(start: Date, end: Date): Promise<WorkoutStatsRecord[]> {
  return (await listWorkoutSessionsInRange(start, end)).map(({ id, equipmentType, exercisedAt, metrics }) => ({
    id, equipmentType, exercisedAt,
    metrics: { durationSeconds: metrics.durationSeconds, distanceKm: metrics.distanceKm, caloriesKcal: metrics.caloriesKcal, floors: metrics.floors, steps: metrics.steps },
  }));
}

/**
 * 저장소에서 ID로 단건 운동 기록을 조회한다.
 */
export async function getWorkoutSessionById(
  id: number
): Promise<WorkoutSessionRecord | null> {
  initializeStore();
  return memoryStore.find((item) => item.id === id) ?? null;
}

/**
 * 저장소에 보관된 기존 운동 기록을 수정한다.
 */
export async function updateWorkoutSession(
  id: number,
  input: WorkoutSessionInput
): Promise<WorkoutSessionRecord | null> {
  initializeStore();
  const index = memoryStore.findIndex((item) => item.id === id);
  if (index === -1) return null;

  const updated: WorkoutSessionRecord = {
    ...memoryStore[index],
    ...input,
    memo: input.memo ?? null,
    updatedAt: new Date().toISOString(),
  };
  memoryStore[index] = updated;
  persistStore();
  return updated;
}

/**
 * 저장소에서 ID에 해당하는 운동 기록을 삭제한다.
 */
export async function deleteWorkoutSession(id: number): Promise<void> {
  initializeStore();
  const index = memoryStore.findIndex((item) => item.id === id);
  if (index !== -1) {
    memoryStore.splice(index, 1);
    persistStore();
  }
}

/**
 * 저장소에서 Health Connect 동기화 상태를 갱신한다.
 */
export async function markWorkoutSessionHealthSynced(
  id: number,
  healthConnectRecordId: string,
  syncedAt = new Date().toISOString(),
  expectedUpdatedAt?: string
): Promise<WorkoutSessionRecord | null> {
  initializeStore();
  const record = memoryStore.find((item) => item.id === id);
  if (!record || (expectedUpdatedAt !== undefined && record.updatedAt !== expectedUpdatedAt)) {
    return null;
  }
  record.healthConnectRecordId = healthConnectRecordId;
  record.healthSyncedAt = syncedAt;
  persistStore();
  return record;
}
