/**
 * 일별 운동량 막대그래프와 월간 운동 달력을 표시한다.
 * 상위 화면의 통계 스냅샷을 현지 날짜별로 그룹화해 별도 저장소 요청 없이 표시한다.
 */

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dayKey, summarize } from '@/analytics/workout-stats';
import type { WorkoutStatsRecord } from '@/types/workout';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const METRICS = [
  { key: 'durationSeconds', label: '시간', unit: '분', divisor: 60, color: '#0284C7' },
  { key: 'caloriesKcal', label: '칼로리', unit: 'kcal', divisor: 1, color: '#EA580C' },
  { key: 'distanceKm', label: '거리', unit: 'km', divisor: 1, color: '#0D9488' },
] as const;

/** 현지 날짜를 기준으로 운동을 그룹화한다. 그래프와 달력에서 동일 날짜의 여러 운동을 합산할 때 사용한다. */
function groupByDay(records: WorkoutStatsRecord[]) {
  const groups = new Map<string, WorkoutStatsRecord[]>();
  for (const record of records) {
    const date = new Date(record.exercisedAt);
    if (!Number.isFinite(date.getTime())) continue;
    const key = dayKey(date);
    const day = groups.get(key) ?? [];
    day.push(record);
    groups.set(key, day);
  }
  return groups;
}

/** 차트와 달력에 표시하는 숫자의 소수점 자릿수를 제한한다. */
function formatValue(value: number): string {
  return Number(value.toFixed(1)).toLocaleString();
}

/** 오늘을 포함한 일곱 날짜의 운동량을 지표별로 합산하여 막대그래프로 표시한다. 지표 변경 시 동일한 날짜 그룹을 재사용한다. */
export function WeeklyActivityChart({ records, start }: { records: WorkoutStatsRecord[]; start: Date }) {
  const [metricIndex, setMetricIndex] = useState(0);
  const metric = METRICS[metricIndex];
  const groups = useMemo(() => groupByDay(records), [records]);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const value = (groups.get(dayKey(date)) ?? []).reduce(
      (total, record) => total + (record.metrics[metric.key] ?? 0) / metric.divisor, 0
    );
    return { date, value };
  });
  const maximum = Math.max(1, ...days.map((day) => day.value));
  const hasActivity = days.some((day) => day.value > 0);

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>일별 운동량</Text>
      <View style={styles.tabs}>
        {METRICS.map((item, index) => (
          <Pressable key={item.key} onPress={() => setMetricIndex(index)} accessibilityRole="button"
            accessibilityState={{ selected: metricIndex === index }}
            style={[styles.tab, metricIndex === index && { backgroundColor: item.color }]}>
            <Text style={[styles.tabText, metricIndex === index && styles.activeTabText]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.caption}>단위 {metric.unit}</Text>
      <View style={styles.chart}>
        {days.map(({ date, value }) => (
          <View key={dayKey(date)} style={styles.chartColumn} accessible
            accessibilityLabel={`${date.getMonth() + 1}월 ${date.getDate()}일 ${formatValue(value)} ${metric.unit}`}>
            <Text style={styles.barValue} numberOfLines={1} adjustsFontSizeToFit>{formatValue(value)}</Text>
            <View style={styles.barTrack}>
              <View style={[styles.bar, { height: value > 0 ? `${Math.max(3, 100 * value / maximum)}%` : 0, backgroundColor: metric.color }]} />
            </View>
            <Text style={styles.dayLabel}>{DAYS[date.getDay()]}</Text>
            <Text style={styles.dateLabel}>{date.getMonth() + 1}/{date.getDate()}</Text>
          </View>
        ))}
      </View>
      {!hasActivity && <Text style={styles.caption}>최근 7일 동안 기록된 {metric.label}이 없습니다.</Text>}
    </View>
  );
}

/**
 * 월별 운동 일자를 표시하고 선택한 날짜의 운동 정보를 합산한다.
 * 전체 통계 스냅샷에서 해당 월만 필터링하므로 월 변경 시 DB를 다시 조회하지 않는다.
 * 한 달의 시작 요일과 실제 일수로 달력 행 수를 계산한다.
 */
export function WorkoutCalendar({ records, today }: { records: WorkoutStatsRecord[]; today: Date }) {
  const todayKey = dayKey(today);
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(todayKey);
  // 전체 기록을 한 번만 월별로 나눈다. 달력의 다음 달·이전 달 이동에는 해당 월의 데이터만 사용한다.
  const byMonth = useMemo(() => {
    const result = new Map<string, WorkoutStatsRecord[]>();
    for (const record of records) {
      const date = new Date(record.exercisedAt);
      if (!Number.isFinite(date.getTime())) continue;
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const items = result.get(key) ?? [];
      items.push(record);
      result.set(key, items);
    }
    return result;
  }, [records]);
  const { monthRecords, groups } = useMemo(() => {
    const monthRecords = byMonth.get(`${month.getFullYear()}-${month.getMonth()}`) ?? [];
    return { monthRecords, groups: groupByDay(monthRecords) };
  }, [byMonth, month]);
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const offset = month.getDay();
  const weekCount = Math.ceil((offset + dayCount) / 7);
  const selectedRecords = groups.get(selected) ?? [];
  const selectedSummary = summarize(selectedRecords);
  const isCurrentMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();
  const changeMonth = (delta: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    setSelected(dayKey(next));
    setMonth(next);
  };

  return (
    <View style={styles.panel}>
      <Text style={styles.title}>운동 달력</Text>
      <View style={styles.monthHeader}>
        <Pressable style={styles.arrow} onPress={() => changeMonth(-1)} accessibilityRole="button" accessibilityLabel="이전 달"><Text style={styles.arrowText}>‹</Text></Pressable>
        <Text style={styles.monthText}>{month.getFullYear()}년 {month.getMonth() + 1}월</Text>
        <Pressable style={styles.arrow} onPress={() => changeMonth(1)} disabled={isCurrentMonth} accessibilityRole="button" accessibilityLabel="다음 달" accessibilityState={{ disabled: isCurrentMonth }}><Text style={[styles.arrowText, isCurrentMonth && styles.disabledArrow]}>›</Text></Pressable>
      </View>
        <>
          <View style={styles.weekRow}>
            {DAYS.map((day) => <Text key={day} style={styles.weekday}>{day}</Text>)}
          </View>
          {Array.from({ length: weekCount }, (_, week) => (
            <View key={week} style={styles.weekRow}>
              {Array.from({ length: 7 }, (_, day) => {
                const number = week * 7 + day - offset + 1;
                if (number < 1 || number > dayCount) return <View key={day} style={styles.calendarCell} />;
                const date = new Date(month.getFullYear(), month.getMonth(), number);
                const key = dayKey(date);
                const count = groups.get(key)?.length ?? 0;
                const isSelected = key === selected;
                return (
                  <Pressable key={day} onPress={() => setSelected(key)} style={styles.calendarCell}
                    accessibilityRole="button" accessibilityState={{ selected: isSelected }} accessibilityLabel={`${number}일, 운동 ${count}회`}>
                    <View style={[styles.dayBadge, count > 0 && styles.workoutDay, key === todayKey && styles.today, isSelected && styles.selectedDay]}>
                      <Text style={[styles.dayNumber, count > 0 && styles.workoutDayText, isSelected && styles.selectedDayText]}>{number}</Text>
                      <View style={[styles.dayDot, count > 0 && styles.workoutDot, isSelected && count > 0 && styles.selectedDot]} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
          <Text style={styles.caption}>운동한 날 {groups.size}일 · 총 {monthRecords.length}회</Text>
          <View style={styles.dayDetails}>
            <Text style={styles.detailTitle}>{selected.split('-').slice(1).join('/')} 운동 기록</Text>
            <Text style={styles.detailText}>{selectedSummary.count ? `${selectedSummary.count}회 · ${formatValue(selectedSummary.minutes)}분 · ${formatValue(selectedSummary.calories)} kcal` : '운동 기록 없음'}</Text>
          </View>
        </>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', gap: 12 },
  title: { color: '#0F172A', fontWeight: '700', fontSize: 17 },
  tabs: { flexDirection: 'row', gap: 6, backgroundColor: '#F1F5F9', padding: 4, borderRadius: 10 },
  tab: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 8 },
  tabText: { color: '#475569', fontWeight: '600', fontSize: 13 },
  activeTabText: { color: '#FFFFFF' },
  caption: { color: '#64748B', fontSize: 12 },
  chart: { flexDirection: 'row', gap: 5 },
  chartColumn: { flex: 1, alignItems: 'center', gap: 4 },
  barValue: { fontSize: 11, fontWeight: '700', color: '#334155', width: '100%', textAlign: 'center' },
  barTrack: { height: 110, width: '70%', backgroundColor: '#F1F5F9', borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  bar: { width: '100%', borderRadius: 6 },
  dayLabel: { color: '#334155', fontWeight: '600', fontSize: 12 },
  dateLabel: { color: '#64748B', fontSize: 10 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthText: { fontWeight: '700', color: '#0F172A', fontSize: 16 },
  arrow: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10, backgroundColor: '#F1F5F9' },
  arrowText: { fontSize: 28, color: '#0284C7', lineHeight: 32 },
  disabledArrow: { color: '#CBD5E1' },
  weekRow: { flexDirection: 'row', alignItems: 'center' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, color: '#64748B' },
  calendarCell: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dayBadge: { width: '90%', maxWidth: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderColor: 'transparent' },
  workoutDay: { backgroundColor: '#E0F2FE' },
  today: { borderColor: '#0284C7' },
  selectedDay: { backgroundColor: '#0284C7' },
  dayNumber: { fontSize: 14, color: '#334155', fontWeight: '600' },
  workoutDayText: { color: '#0369A1' },
  selectedDayText: { color: '#FFFFFF' },
  dayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  workoutDot: { backgroundColor: '#0284C7' },
  selectedDot: { backgroundColor: '#FFFFFF' },
  dayDetails: { borderRadius: 10, backgroundColor: '#F1F5F9', padding: 12, gap: 4 },
  detailTitle: { color: '#0F172A', fontWeight: '700', fontSize: 13 },
  detailText: { color: '#475569', fontSize: 13 },
});
