import type { WorkoutSessionRecord } from '../types/workout';

export type HealthConnectAvailability =
  | { available: true }
  | {
      available: false;
      reason: 'unsupported_platform' | 'unavailable' | 'update_required';
      message: string;
    };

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

export type HealthWriteRecordType =
  | 'ExerciseSession'
  | 'TotalCaloriesBurned'
  | 'Distance'
  | 'Steps'
  | 'FloorsClimbed';

export interface HealthSyncService {
  checkAvailability(): Promise<HealthConnectAvailability>;
  exportWorkout(session: WorkoutSessionRecord): Promise<HealthExportResult>;
  openSettings(): void;
}
