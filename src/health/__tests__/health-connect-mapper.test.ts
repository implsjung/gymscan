/**
 * 운동기구별 Health Connect 유형 변환, 메모 구성, 기록별 전송 필드를 검증한다.
 * 누락된 운동 시간과 로컬 ID를 이용한 중복 방지 식별자 생성 사례도 포함한다.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildExerciseNotes,
  buildHealthConnectRecords,
  HEALTH_CONNECT_EXERCISE_TYPE,
  mapEquipmentToExerciseType,
} from '../health-connect-mapper.ts';
import type { WorkoutMetrics } from '../../types/workout.ts';

function emptyMetrics(overrides: Partial<WorkoutMetrics> = {}): WorkoutMetrics {
  return {
    durationSeconds: null,
    distanceKm: null,
    caloriesKcal: null,
    speedKmh: null,
    inclinePercent: null,
    floors: null,
    steps: null,
    spm: null,
    rpm: null,
    level: null,
    watts: null,
    heartRateBpm: null,
    ...overrides,
  };
}

describe('mapEquipmentToExerciseType', () => {
  it('maps treadmill to walking when speed is below 6 km/h and running otherwise', () => {
    assert.equal(
      mapEquipmentToExerciseType('treadmill', 5.2),
      HEALTH_CONNECT_EXERCISE_TYPE.WALKING
    );
    assert.equal(
      mapEquipmentToExerciseType('treadmill', 9.0),
      HEALTH_CONNECT_EXERCISE_TYPE.RUNNING_TREADMILL
    );
    assert.equal(
      mapEquipmentToExerciseType('treadmill', null),
      HEALTH_CONNECT_EXERCISE_TYPE.RUNNING_TREADMILL
    );
  });

  it('maps stair climber, cycle, elliptical, rower, and other', () => {
    assert.equal(
      mapEquipmentToExerciseType('stair_climber'),
      HEALTH_CONNECT_EXERCISE_TYPE.STAIR_CLIMBING_MACHINE
    );
    assert.equal(
      mapEquipmentToExerciseType('cycle'),
      HEALTH_CONNECT_EXERCISE_TYPE.BIKING_STATIONARY
    );
    assert.equal(
      mapEquipmentToExerciseType('elliptical'),
      HEALTH_CONNECT_EXERCISE_TYPE.ELLIPTICAL
    );
    assert.equal(
      mapEquipmentToExerciseType('rower'),
      HEALTH_CONNECT_EXERCISE_TYPE.ROWING_MACHINE
    );
    assert.equal(
      mapEquipmentToExerciseType('other'),
      HEALTH_CONNECT_EXERCISE_TYPE.OTHER_WORKOUT
    );
  });
});

describe('buildExerciseNotes', () => {
  it('formats extra machine metrics and user memo cleanly', () => {
    const notes = buildExerciseNotes({
      metrics: emptyMetrics({
        speedKmh: 8.5,
        inclinePercent: 3,
        heartRateBpm: 148,
      }),
      memo: '인터벌 3세트',
    });

    assert.equal(notes, '속도 8.5 km/h · 경사도 3% · 심박 148 bpm · 인터벌 3세트');
  });

  it('returns undefined when no extra metrics or memo exist', () => {
    const notes = buildExerciseNotes({
      metrics: emptyMetrics({ durationSeconds: 1200, caloriesKcal: 250 }),
      memo: '   ',
    });

    assert.equal(notes, undefined);
  });
});

describe('buildHealthConnectRecords', () => {
  it('builds ExerciseSession and present metric records with idempotent clientRecordIds', () => {
    const result = buildHealthConnectRecords(
      {
        equipmentType: 'stair_climber',
        exercisedAt: '2026-12-15T12:30:00.000Z',
        metrics: emptyMetrics({
          durationSeconds: 1800,
          caloriesKcal: 320,
          floors: 110,
          steps: 1760,
          level: 10,
          spm: 64,
        }),
        memo: null,
      },
      { sessionId: 42 }
    );

    assert.equal(result.usedFallbackDuration, false);
    assert.deepEqual(result.requiredWriteTypes, [
      'ExerciseSession',
      'TotalCaloriesBurned',
      'Steps',
      'FloorsClimbed',
    ]);

    const exercise = result.records[0];
    assert.equal(exercise.recordType, 'ExerciseSession');
    if (exercise.recordType === 'ExerciseSession') {
      assert.equal(exercise.startTime, '2026-12-15T12:00:00.000Z');
      assert.equal(exercise.endTime, '2026-12-15T12:30:00.000Z');
      assert.equal(
        exercise.exerciseType,
        HEALTH_CONNECT_EXERCISE_TYPE.STAIR_CLIMBING_MACHINE
      );
      assert.equal(exercise.title, '천국의 계단');
      assert.equal(exercise.notes, '레벨 10 · 64 SPM');
      assert.equal(exercise.metadata?.clientRecordId, 'gymscan_exercise_42');
    }

    const calories = result.records.find(
      (record) => record.recordType === 'TotalCaloriesBurned'
    );
    assert.ok(calories && calories.recordType === 'TotalCaloriesBurned');
    assert.deepEqual(calories.energy, { value: 320, unit: 'kilocalories' });
    assert.equal(calories.metadata?.clientRecordId, 'gymscan_calories_42');

    const floors = result.records.find(
      (record) => record.recordType === 'FloorsClimbed'
    );
    assert.ok(floors && floors.recordType === 'FloorsClimbed');
    assert.equal(floors.floors, 110);
  });

  it('converts distanceKm to meters and uses fallback duration when missing', () => {
    const result = buildHealthConnectRecords({
      equipmentType: 'treadmill',
      exercisedAt: '2026-12-15T10:01:00.000Z',
      metrics: emptyMetrics({
        distanceKm: 5.42,
      }),
      memo: null,
    });

    assert.equal(result.usedFallbackDuration, true);
    assert.equal(result.records[0].startTime, '2026-12-15T10:00:00.000Z');
    assert.equal(result.records[0].endTime, '2026-12-15T10:01:00.000Z');

    const distance = result.records.find((record) => record.recordType === 'Distance');
    assert.ok(distance && distance.recordType === 'Distance');
    assert.deepEqual(distance.distance, { value: 5420, unit: 'meters' });
  });
});
