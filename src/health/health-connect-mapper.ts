/**
 * GymScan 운동 기록을 Android Health Connect의 표준 운동·칼로리·거리·걸음·층수 레코드로 변환한다.
 * 세션의 운동 일시와 시간, 로컬 ID를 이용하여 시간 범위와 재전송용 식별자를 생성한다.
 */

import type { EquipmentType, WorkoutSessionInput } from '../types/workout';
import type { HealthWriteRecordType } from './types';

/**
 * Android Health Connect `ExerciseType` 정수 상수이다.
 * (`react-native-health-connect/src/constants.ts` 기준)
 */
export const HEALTH_CONNECT_EXERCISE_TYPE = {
  OTHER_WORKOUT: 0,
  BIKING_STATIONARY: 9,
  ELLIPTICAL: 25,
  ROWING_MACHINE: 54,
  RUNNING_TREADMILL: 57,
  STAIR_CLIMBING_MACHINE: 69,
  WALKING: 79,
} as const;

const EQUIPMENT_TITLE_KO: Record<EquipmentType, string> = {
  treadmill: '런닝머신',
  stair_climber: '천국의 계단',
  cycle: '실내 사이클',
  elliptical: '일립티컬',
  rower: '로잉머신',
  other: '유산소 운동',
};

export interface MappedExerciseSessionRecord {
  recordType: 'ExerciseSession';
  startTime: string;
  endTime: string;
  exerciseType: number;
  title: string;
  notes?: string;
  metadata?: { clientRecordId: string };
}

export interface MappedTotalCaloriesBurnedRecord {
  recordType: 'TotalCaloriesBurned';
  startTime: string;
  endTime: string;
  energy: { value: number; unit: 'kilocalories' };
  metadata?: { clientRecordId: string };
}

export interface MappedDistanceRecord {
  recordType: 'Distance';
  startTime: string;
  endTime: string;
  distance: { value: number; unit: 'meters' };
  metadata?: { clientRecordId: string };
}

export interface MappedStepsRecord {
  recordType: 'Steps';
  startTime: string;
  endTime: string;
  count: number;
  metadata?: { clientRecordId: string };
}

export interface MappedFloorsClimbedRecord {
  recordType: 'FloorsClimbed';
  startTime: string;
  endTime: string;
  floors: number;
  metadata?: { clientRecordId: string };
}

export type MappedHealthConnectRecord =
  | MappedExerciseSessionRecord
  | MappedTotalCaloriesBurnedRecord
  | MappedDistanceRecord
  | MappedStepsRecord
  | MappedFloorsClimbedRecord;

export interface BuildHealthRecordsOptions {
  /** 로컬 DB 세션 ID가 있으면 멱등성 보장을 위해 `clientRecordId`를 부여한다. */
  sessionId?: number;
  /** 운동 시간이 누락/0일 때 사용할 최소 기본 시간(초). 기본값 60초. */
  fallbackDurationSeconds?: number;
}

/**
 * GymScan 기구 타입을 Health Connect `ExerciseType` 상수로 변환한다.
 */
export function mapEquipmentToExerciseType(
  equipmentType: EquipmentType,
  speedKmh?: number | null
): number {
  switch (equipmentType) {
    case 'treadmill':
      if (speedKmh != null && speedKmh > 0 && speedKmh < 6.0) {
        return HEALTH_CONNECT_EXERCISE_TYPE.WALKING;
      }
      return HEALTH_CONNECT_EXERCISE_TYPE.RUNNING_TREADMILL;
    case 'stair_climber':
      return HEALTH_CONNECT_EXERCISE_TYPE.STAIR_CLIMBING_MACHINE;
    case 'cycle':
      return HEALTH_CONNECT_EXERCISE_TYPE.BIKING_STATIONARY;
    case 'elliptical':
      return HEALTH_CONNECT_EXERCISE_TYPE.ELLIPTICAL;
    case 'rower':
      return HEALTH_CONNECT_EXERCISE_TYPE.ROWING_MACHINE;
    case 'other':
    default:
      return HEALTH_CONNECT_EXERCISE_TYPE.OTHER_WORKOUT;
  }
}

/**
 * Health Connect 표준 레코드에 직접 매핑되지 않는 기구 지표와 메모를 요약 문자열로 만듭니다.
 */
export function buildExerciseNotes(
  session: Pick<WorkoutSessionInput, 'metrics' | 'memo'>
): string | undefined {
  const { metrics, memo } = session;
  const parts: string[] = [];

  if (metrics.speedKmh != null && metrics.speedKmh > 0) {
    parts.push(`속도 ${metrics.speedKmh} km/h`);
  }
  if (metrics.inclinePercent != null && metrics.inclinePercent > 0) {
    parts.push(`경사도 ${metrics.inclinePercent}%`);
  }
  if (metrics.level != null && metrics.level > 0) {
    parts.push(`레벨 ${metrics.level}`);
  }
  if (metrics.spm != null && metrics.spm > 0) {
    parts.push(`${metrics.spm} SPM`);
  }
  if (metrics.rpm != null && metrics.rpm > 0) {
    parts.push(`${metrics.rpm} RPM`);
  }
  if (metrics.watts != null && metrics.watts > 0) {
    parts.push(`${metrics.watts} W`);
  }
  if (metrics.heartRateBpm != null && metrics.heartRateBpm > 0) {
    parts.push(`심박 ${metrics.heartRateBpm} bpm`);
  }

  const trimmedMemo = memo?.trim();
  if (trimmedMemo) {
    parts.push(trimmedMemo);
  }

  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function makeClientMetadata(
  sessionId: number | undefined,
  suffix: string
): { clientRecordId: string } | undefined {
  if (sessionId == null) {
    return undefined;
  }
  return { clientRecordId: `gymscan_${suffix}_${sessionId}` };
}

/**
 * GymScan 운동 세션을 Health Connect `insertRecords` 입력 배열로 변환한다.
 */
export function buildHealthConnectRecords(
  session: Pick<
    WorkoutSessionInput,
    'equipmentType' | 'metrics' | 'exercisedAt' | 'memo'
  >,
  options: BuildHealthRecordsOptions = {}
): {
  records: MappedHealthConnectRecord[];
  requiredWriteTypes: HealthWriteRecordType[];
  usedFallbackDuration: boolean;
} {
  const endMs = Date.parse(session.exercisedAt);
  if (Number.isNaN(endMs)) {
    throw new Error('유효한 운동 일시(exercisedAt)가 아닙니다.');
  }

  const rawDuration = session.metrics.durationSeconds;
  const hasValidDuration = rawDuration != null && rawDuration > 0;
  const fallbackSeconds = options.fallbackDurationSeconds ?? 60;
  const durationSeconds = hasValidDuration ? rawDuration : fallbackSeconds;
  const startTime = new Date(endMs - durationSeconds * 1000).toISOString();
  const endTime = new Date(endMs).toISOString();

  const notes = buildExerciseNotes(session);
  const exerciseRecord: MappedExerciseSessionRecord = {
    recordType: 'ExerciseSession',
    startTime,
    endTime,
    exerciseType: mapEquipmentToExerciseType(
      session.equipmentType,
      session.metrics.speedKmh
    ),
    title: EQUIPMENT_TITLE_KO[session.equipmentType] ?? EQUIPMENT_TITLE_KO.other,
    ...(notes ? { notes } : {}),
    ...(options.sessionId != null
      ? { metadata: makeClientMetadata(options.sessionId, 'exercise') }
      : {}),
  };

  const records: MappedHealthConnectRecord[] = [exerciseRecord];
  const { metrics } = session;

  if (metrics.caloriesKcal != null && metrics.caloriesKcal > 0) {
    records.push({
      recordType: 'TotalCaloriesBurned',
      startTime,
      endTime,
      energy: { value: metrics.caloriesKcal, unit: 'kilocalories' },
      ...(options.sessionId != null
        ? { metadata: makeClientMetadata(options.sessionId, 'calories') }
        : {}),
    });
  }

  if (metrics.distanceKm != null && metrics.distanceKm > 0) {
    records.push({
      recordType: 'Distance',
      startTime,
      endTime,
      distance: { value: Math.round(metrics.distanceKm * 1000), unit: 'meters' },
      ...(options.sessionId != null
        ? { metadata: makeClientMetadata(options.sessionId, 'distance') }
        : {}),
    });
  }

  if (metrics.steps != null && metrics.steps > 0) {
    records.push({
      recordType: 'Steps',
      startTime,
      endTime,
      count: Math.round(metrics.steps),
      ...(options.sessionId != null
        ? { metadata: makeClientMetadata(options.sessionId, 'steps') }
        : {}),
    });
  }

  if (metrics.floors != null && metrics.floors > 0) {
    records.push({
      recordType: 'FloorsClimbed',
      startTime,
      endTime,
      floors: metrics.floors,
      ...(options.sessionId != null
        ? { metadata: makeClientMetadata(options.sessionId, 'floors') }
        : {}),
    });
  }

  const requiredWriteTypes = Array.from(
    new Set(records.map((record) => record.recordType))
  );

  return {
    records,
    requiredWriteTypes,
    usedFallbackDuration: !hasValidDuration,
  };
}
