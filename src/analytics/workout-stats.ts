/**
 * 운동 지표 집계와 현지 날짜 기반 성과 분석의 순수 함수 모듈이다.
 * UI, 위젯, 알림이 같은 계산 규칙을 사용하며 네이티브 API에 의존하지 않는다.
 */

import type { EquipmentType, WorkoutStatsRecord } from '@/types/workout';

/** 최고 기록과 직전 운동 비교에 사용하는 지표의 표시 단위와 변환 비율이다. */
export const comparisonMetrics: { key: keyof WorkoutStatsRecord['metrics']; label: string; unit: string; divisor: number }[] = [
  { key: 'durationSeconds', label: '시간', unit: '분', divisor: 60 },
  { key: 'distanceKm', label: '거리', unit: 'km', divisor: 1 },
  { key: 'caloriesKcal', label: '칼로리', unit: 'kcal', divisor: 1 },
  { key: 'floors', label: '층수', unit: '층', divisor: 1 },
  { key: 'steps', label: '스텝', unit: '회', divisor: 1 },
];

/** 날짜를 단말의 현지 시간 기준으로 그룹화하는 키를 생성한다. UTC 날짜를 사용하면 자정 전후 운동이 다른 날에 포함된다. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** 오늘을 포함한 최근 7일의 시작 시각이다. 달력 날짜 연산으로 일광절약시간제 변경에도 대응한다. */
export function recentWeekStart(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
}

/** 주간 목표와 위젯을 위한 월요일 00:00을 반환한다. 최근 7일 통계와는 시작 기준이 다르다. */
export function weekStart(now: Date): Date {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  day.setDate(day.getDate() - (day.getDay() + 6) % 7);
  return day;
}

/** 현지 날짜의 순번을 UTC 기준 정수로 변환한다. 시간대 및 일광절약시간제 차이와 무관하게 연속 날짜를 비교한다. */
function dayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

/** 운동 횟수, 총 시간, 칼로리, 거리 및 기구별 횟수를 한 번의 순회로 집계한다. 누락된 지표는 합계에 반영하지 않는다. */
export function summarizeWorkouts(records: WorkoutStatsRecord[]) {
  const total = { count: 0, durationSeconds: 0, calories: 0, distanceKm: 0, equipmentCounts: {} as Partial<Record<EquipmentType, number>> };
  for (const record of records) {
    total.count++;
    total.durationSeconds += record.metrics.durationSeconds ?? 0;
    total.calories += record.metrics.caloriesKcal ?? 0;
    total.distanceKm += record.metrics.distanceKm ?? 0;
    total.equipmentCounts[record.equipmentType] = (total.equipmentCounts[record.equipmentType] ?? 0) + 1;
  }
  return total;
}

/** 목표와 알림에서 필요한 세 가지 수치로 집계 결과를 변환한다. */
export function summarize(records: WorkoutStatsRecord[]) {
  const { count, durationSeconds, calories } = summarizeWorkouts(records);
  return { count, minutes: durationSeconds / 60, calories };
}

/**
 * 운동한 날짜를 중복 제거한 뒤 현재 연속 일수, 최장 연속 일수, 이번 주 출석 일수를 계산한다.
 * 미래 및 잘못된 일시를 제외하고 오늘 기록이 없으면 어제까지 연속 기록을 인정한다.
 * 날짜 파싱과 중복 제거를 한 번만 수행하고 정렬된 고유 날짜만 비교한다.
 */
export function streaks(records: WorkoutStatsRecord[], now = new Date()) {
  const days = new Set<number>();
  const nowMs = now.getTime();
  const startDay = dayNumber(weekStart(now));
  for (const record of records) {
    const date = new Date(record.exercisedAt);
    const time = date.getTime();
    if (Number.isFinite(time) && time <= nowMs) days.add(dayNumber(date));
  }
  let cursor = dayNumber(now);
  if (!days.has(cursor)) cursor--;
  let current = 0;
  while (days.has(cursor)) {
    current++;
    cursor--;
  }
  let longest = 0;
  let weeklyDays = 0;
  let previous = -Infinity;
  let run = 0;
  for (const day of [...days].sort((a, b) => a - b)) {
    run = day === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    if (day >= startDay) weeklyDays++;
    previous = day;
  }
  return { current, longest, weeklyDays };
}

/** 선택한 기구의 기록을 운동 일시 및 ID 내림차순으로 반환한다. 동일 시간에 저장된 기록의 비교 순서도 일정하게 유지한다. */
export function equipmentHistory<T extends WorkoutStatsRecord>(records: T[], equipment: EquipmentType): T[] {
  return records.filter((record) => record.equipmentType === equipment).sort((a, b) => Date.parse(b.exercisedAt) - Date.parse(a.exercisedAt) || b.id - a.id);
}
