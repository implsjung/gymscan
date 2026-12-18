/**
 * 주간 시작 시각, 연속 운동 날짜 집계, 동일 기구 기록 정렬을 검증한다.
 * 현지 날짜 및 동일 날짜 중복 운동이라는 경계 상황을 포함한다.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { equipmentHistory, streaks, summarize, summarizeWorkouts, weekStart } from '../workout-stats.ts';
import type { WorkoutSessionRecord } from '../../types/workout';

function record(id: number, day: number, equipmentType: WorkoutSessionRecord['equipmentType'] = 'treadmill'): WorkoutSessionRecord {
  const date = new Date(2026, 11, day, 12).toISOString();
  return {
    id, equipmentType, exercisedAt: date, createdAt: date, updatedAt: date,
    memo: null, croppedImageUri: null, rawOcrText: '', lowConfidenceFields: [],
    healthConnectRecordId: null, healthSyncedAt: null,
    metrics: { durationSeconds: 1800, caloriesKcal: 220, distanceKm: 3, speedKmh: null, inclinePercent: null, floors: null, steps: null, spm: null, rpm: null, level: null, watts: null, heartRateBpm: null },
  };
}

describe('운동 성과 집계', () => {
  it('주간 목표는 월요일을 기준으로 집계한다', () => {
    const start = weekStart(new Date(2026, 11, 19, 18));
    assert.equal(start.getDate(), 14);
    assert.equal(start.getHours(), 0);
    assert.deepEqual(summarize([record(1, 14), record(2, 15)]), { count: 2, minutes: 60, calories: 440 });
  });

  it('같은 날짜 여러 운동은 연속 일수를 늘리지 않고 오늘 운동하기 전에는 어제까지 인정한다', () => {
    const rows = [record(1, 14), record(2, 15), record(3, 15), record(4, 17), record(5, 18)];
    assert.deepEqual(streaks(rows, new Date(2026, 11, 19, 8)), { current: 2, longest: 2, weeklyDays: 4 });
  });

  it('동일 기구의 최신 기록과 직전 기록을 내림차순으로 반환한다', () => {
    const rows = [record(1, 14), record(2, 19, 'cycle'), record(3, 18)];
    assert.deepEqual(equipmentHistory(rows, 'treadmill').map((row) => row.id), [3, 1]);
  });

  it('통계 조회용 최소 지표에서도 거리와 기구별 횟수를 올바르게 계산한다', () => {
    const rows = [record(1, 14), record(2, 15, 'cycle'), record(3, 16)];
    rows[1].metrics.distanceKm = null;
    const total = summarizeWorkouts(rows);
    assert.equal(total.count, 3);
    assert.equal(total.distanceKm, 6);
    assert.deepEqual(total.equipmentCounts, { treadmill: 2, cycle: 1 });
  });

  it('미래 기록과 잘못된 일시가 연속 운동 및 출석 일수에 포함되지 않는다', () => {
    const invalid = { ...record(3, 16), exercisedAt: 'invalid' };
    assert.deepEqual(streaks([record(1, 18), record(2, 20), invalid], new Date(2026, 11, 19, 8)), { current: 1, longest: 1, weeklyDays: 1 });
  });
});
