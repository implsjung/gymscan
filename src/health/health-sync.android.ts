/**
 * Android Health Connect SDK를 초기화하고 필요한 쓰기 권한을 확인하여 기록을 전송한다.
 * 라이브러리의 단일 유형 등록 제한에 맞춰 순차 전송하고 부분 실패 시 같은 식별자로 재시도할 수 있게 한다.
 */

import {
  SdkAvailabilityStatus,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  insertRecords,
  openHealthConnectSettings,
  requestPermission,
  type Permission,
} from 'react-native-health-connect';
import type { WorkoutSessionRecord } from '../types/workout';
import { buildHealthConnectRecords } from './health-connect-mapper';
import type {
  HealthConnectAvailability,
  HealthExportResult,
  HealthWriteRecordType,
} from './types';

/**
 * 현재 Android 기기에서 Health Connect SDK를 사용할 수 있는지 확인한다.
 */
export async function checkHealthConnectAvailability(): Promise<HealthConnectAvailability> {
  try {
    const status = await getSdkStatus();
    if (status === SdkAvailabilityStatus.SDK_AVAILABLE) {
      return { available: true };
    }
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return {
        available: false,
        reason: 'update_required',
        message: 'Health Connect 앱 설치 또는 업데이트가 필요합니다.',
      };
    }
    return {
      available: false,
      reason: 'unavailable',
      message: '이 기기에서는 Health Connect를 사용할 수 없습니다.',
    };
  } catch (error) {
    return {
      available: false,
      reason: 'unavailable',
      message:
        error instanceof Error
          ? error.message
          : 'Health Connect 상태를 확인하지 못했습니다.',
    };
  }
}

/**
 * 지정된 레코드 타입에 대한 Health Connect 쓰기 권한을 확인하고, 부족한 권한만 요청한다.
 */
async function ensureHealthConnectWritePermissions(
  recordTypes: HealthWriteRecordType[], requestMissing = true
): Promise<boolean> {
  const initialized = await initialize();
  if (!initialized) {
    return false;
  }

  const granted = await getGrantedPermissions();
  const grantedWriteSet = new Set(
    granted
      .filter((perm): perm is Permission => 'accessType' in perm && perm.accessType === 'write')
      .map((perm) => perm.recordType)
  );

  const missingPermissions: Permission[] = recordTypes
    .filter((recordType) => !grantedWriteSet.has(recordType))
    .map((recordType) => ({
      accessType: 'write',
      recordType,
    }));

  if (missingPermissions.length === 0) {
    return true;
  }
  if (!requestMissing) return false;

  const newlyGranted = await requestPermission(missingPermissions);
  const newlyGrantedSet = new Set(
    newlyGranted
      .filter((perm): perm is Permission => 'accessType' in perm && perm.accessType === 'write')
      .map((perm) => perm.recordType)
  );

  return missingPermissions.every((perm) => newlyGrantedSet.has(perm.recordType));
}

/**
 * GymScan 운동 기록을 Android Health Connect에 내보냅니다.
 * 삼성 헬스에서 이 기록을 보려면 삼성 헬스 설정 → Health Connect 읽기 권한이 켜져 있어야 한다.
 */
export async function exportWorkoutToHealthConnect(
  session: WorkoutSessionRecord, requestMissing = true
): Promise<HealthExportResult> {
  const availability = await checkHealthConnectAvailability();
  if (!availability.available) {
    return {
      ok: false,
      reason: availability.reason,
      message: availability.message,
    };
  }

  let mapped: ReturnType<typeof buildHealthConnectRecords>;
  try {
    mapped = buildHealthConnectRecords(session, { sessionId: session.id });
  } catch (error) {
    return {
      ok: false,
      reason: 'invalid_data',
      message:
        error instanceof Error
          ? error.message
          : 'Health Connect로 변환할 운동 데이터가 올바르지 않습니다.',
    };
  }

  try {
    const hasPermissions = await ensureHealthConnectWritePermissions(
      mapped.requiredWriteTypes, requestMissing
    );
    if (!hasPermissions) {
      return {
        ok: false,
        reason: 'permission_denied',
        message: 'Health Connect 운동 기록 쓰기 권한이 허용되지 않았습니다.',
      };
    }

    const insertedIds: string[] = [];
    let primaryRecordId = `gymscan_exercise_${session.id}`;
    // 라이브러리는 insertRecords 한 번에 동일한 기록 유형만 받는다.
    // 같은 클라이언트 ID와 수정 버전을 유지하여 일부 전송 실패 후에도 중복 없이 다시 요청할 수 있게 한다.
    for (const record of mapped.records) {
      try {
        const ids = await insertRecords([{
          ...record,
          metadata: {
            ...record.metadata,
            clientRecordVersion: Date.parse(session.updatedAt),
          },
        }]);
        insertedIds.push(...ids);
        if (record.recordType === 'ExerciseSession' && ids[0]) {
          primaryRecordId = ids[0];
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`${record.recordType} 전송 실패: ${message}`);
      }
    }
    return {
      ok: true,
      recordId: primaryRecordId,
      syncedAt: new Date().toISOString(),
      insertedCount: insertedIds.length,
    };
  } catch (error) {
    return {
      ok: false,
      reason: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Health Connect 내보내기 중 오류가 발생했습니다.',
    };
  }
}

/**
 * 기기의 Health Connect 설정 화면을 엽니다.
 */
export function openHealthSettings(): void {
  openHealthConnectSettings();
}
