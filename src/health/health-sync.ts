/**
 * Health Connect를 지원하지 않는 iOS와 웹의 플랫폼 대체 구현이다.
 * 동일한 서비스 계약을 통해 가용성 및 전송 실패 이유를 반환하고 OS 설정 요청을 무시한다.
 */

import type { WorkoutSessionRecord } from '../types/workout';
import type {
  HealthConnectAvailability,
  HealthExportResult,
} from './types';

/**
 * Android 외 플랫폼(iOS/Web)에서는 Health Connect를 지원하지 않는다.
 */
export async function checkHealthConnectAvailability(): Promise<HealthConnectAvailability> {
  return {
    available: false,
    reason: 'unsupported_platform',
    message: 'Health Connect 연동은 Android 기기에서만 지원됩니다.',
  };
}

/**
 * Android 외 플랫폼용 폴백: 미지원 안내를 반환한다.
 */
export async function exportWorkoutToHealthConnect(
  _session: WorkoutSessionRecord, _requestMissing = true
): Promise<HealthExportResult> {
  return {
    ok: false,
    reason: 'unsupported_platform',
    message: 'Health Connect 내보내기는 Android 기기에서만 사용할 수 있습니다.',
  };
}

/**
 * Android 외 플랫폼용 폴백: 아무 동작도 하지 않는다.
 */
export function openHealthSettings(): void {
  // Android 외 환경에서는 Health Connect 설정 화면이 없으므로 종료한다.
}
