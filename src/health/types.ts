/**
 * Health Connect 가용성, 전송 결과, 기록 유형의 공통 계약을 정의한다.
 * 정상 결과 및 실패 원인을 구분하는 유니언으로 플랫폼별 연동 결과를 일관되게 처리한다.
 */

/** SDK 가용 여부와 실패 시 사용자에게 보여줄 원인 및 메시지를 포함한다. */
export type HealthConnectAvailability =
  | { available: true }
  | {
      available: false;
      reason: 'unsupported_platform' | 'unavailable' | 'update_required';
      message: string;
    };

/** 전체 기록 전송이 성공한 경우 대표 ID와 완료 시각을, 실패한 경우 재시도 판단에 필요한 이유를 제공한다. */
export type HealthExportResult =
  | {
      ok: true;
      recordId: string;
      syncedAt: string;
      insertedCount: number;
    }
  | {
      ok: false;
      reason:
        | 'unsupported_platform'
        | 'unavailable'
        | 'update_required'
        | 'permission_denied'
        | 'invalid_data'
        | 'error';
      message: string;
    };

/** 앱이 Health Connect에 기록하도록 권한을 요청하는 다섯 가지 데이터 유형이다. */
export type HealthWriteRecordType =
  | 'ExerciseSession'
  | 'TotalCaloriesBurned'
  | 'Distance'
  | 'Steps'
  | 'FloorsClimbed';
