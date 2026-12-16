import type { WorkoutSessionRecord } from '../types/workout';
import type {
  HealthConnectAvailability,
  HealthExportResult,
  HealthWriteRecordType,
} from './types';

/**
 * Android 외 플랫폼(iOS/Web)에서는 Health Connect를 지원하지 않습니다.
 */
export async function checkHealthConnectAvailability(): Promise<HealthConnectAvailability> {
  return {
    available: false,
    reason: 'unsupported_platform',
    message: 'Health Connect 연동은 Android 기기에서만 지원됩니다.',
  };
}

/**
 * Android 외 플랫폼용 폴백: 항상 false를 반환합니다.
 */
export async function ensureHealthConnectWritePermissions(
  _recordTypes: HealthWriteRecordType[]
): Promise<boolean> {
  return false;
}

/**
 * Android 외 플랫폼용 폴백: 미지원 안내를 반환합니다.
 */
export async function exportWorkoutToHealthConnect(
  _session: WorkoutSessionRecord
): Promise<HealthExportResult> {
  return {
    ok: false,
    reason: 'unsupported_platform',
    message: 'Health Connect 내보내기는 Android 기기에서만 사용할 수 있습니다.',
  };
}

/**
 * Android 외 플랫폼용 폴백: 아무 동작도 하지 않습니다.
 */
export function openHealthSettings(): void {
  // no-op on non-Android platforms
}
