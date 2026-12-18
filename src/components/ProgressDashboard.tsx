/**
 * 주간 목표 및 연속 운동 정보, 기구별 최고 기록과 이전 기록을 비교한다.
 * 전체 운동 기록에서 필요한 지표를 계산하고 기구를 선택한 경우에 해당 기록의 최대값과 증감을 표시한다.
 */

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { comparisonMetrics, equipmentHistory, streaks, summarize, weekStart } from '@/analytics/workout-stats';
import { equipmentOptions } from '@/constants/workout';
import type { WorkoutPreferences } from '@/db/preferences';
import type { EquipmentType, WorkoutStatsRecord } from '@/types/workout';

/**
 * 주간 목표, 연속 운동, 기구별 최고 기록 및 최근 운동 비교를 표시한다.
 * 상위 화면에서 조회한 스냅샷을 사용해 독립적인 데이터베이스 요청을 만들지 않는다.
 * 기구 변경 시 해당 기구에 대한 비교만 다시 계산한다.
 */
export function ProgressDashboard({ records, preferences, now }: { records: WorkoutStatsRecord[]; preferences: WorkoutPreferences; now: Date }) {
  const [equipment, setEquipment] = useState<EquipmentType>('treadmill');
  const { week, streak } = useMemo(() => {
    const start = weekStart(now).getTime();
    return { week: summarize(records.filter((record) => Date.parse(record.exercisedAt) >= start)), streak: streaks(records, now) };
  }, [records, now]);
  const history = useMemo(() => equipmentHistory(records, equipment), [records, equipment]);
  const goals = [
    { label: '운동 횟수', value: week.count, goal: preferences.weeklyWorkouts, unit: '회' },
    { label: '운동 시간', value: Math.floor(week.minutes), goal: preferences.weeklyMinutes, unit: '분' },
    { label: '소모 칼로리', value: Math.round(week.calories), goal: preferences.weeklyCalories, unit: 'kcal' },
  ];
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.title}>이번 주 목표</Text>
        {goals.map(({ label, value, goal, unit }) => (
          <View key={label} style={styles.group}>
            <View style={styles.row}><Text style={styles.label}>{label}</Text><Text style={styles.value}>{value} / {goal} {unit}</Text></View>
            <View style={styles.track}><View style={[styles.bar, { width: `${Math.min(100, value / goal * 100)}%` }]} /></View>
          </View>
        ))}
        <View style={styles.row}><Text style={styles.label}>이번 주 운동한 날</Text><Text style={styles.value}>{streak.weeklyDays}/7일</Text></View>
        <View style={styles.row}><Text style={styles.label}>연속 운동</Text><Text style={styles.value}>{streak.current}일 · 최장 {streak.longest}일</Text></View>
      </View>
      <View style={styles.card}>
        <Text style={styles.title}>기구별 개인 기록</Text>
        <View style={styles.options}>
          {equipmentOptions.map(({ value, label }) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: equipment === value }} onPress={() => setEquipment(value)} style={[styles.option, equipment === value && styles.active]}><Text style={[styles.label, equipment === value && styles.activeText]}>{label}</Text></Pressable>)}
        </View>
        {history.length ? comparisonMetrics.map(({ key, label, unit, divisor }) => {
          // 지표 배열을 새로 만들지 않고 기록을 한 번 순회하며 최대값을 찾는다.
          let best: number | null = null;
          for (const record of history) {
            const value = record.metrics[key];
            if (value !== null) best = best === null ? value : Math.max(best, value);
          }
          if (best === null) return null;
          const latest = history[0]?.metrics[key];
          const previous = history[1]?.metrics[key];
          const delta = latest != null && previous != null ? (latest - previous) / divisor : null;
          return <View key={key} style={styles.group}><View style={styles.row}><Text style={styles.label}>{label} 최고 기록</Text><Text style={styles.value}>{Number((best / divisor).toFixed(2))} {unit}</Text></View><Text style={styles.caption}>최근 {latest == null ? '미기록' : `${Number((latest / divisor).toFixed(2))} ${unit}`} · 이전 대비 {delta == null ? '비교 데이터 없음' : `${delta > 0 ? '+' : ''}${Number(delta.toFixed(2))} ${unit}`}</Text></View>;
        }) : <Text style={styles.caption}>이 기구의 운동 기록이 없습니다.</Text>}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', gap: 12 },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  group: { gap: 6 },
  label: { fontSize: 13, color: '#334155' },
  value: { fontWeight: '700', color: '#0369A1', fontSize: 14 },
  caption: { fontSize: 12, color: '#64748B' },
  track: { height: 9, borderRadius: 5, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  bar: { height: 9, backgroundColor: '#0284C7', borderRadius: 5 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: { padding: 9, borderRadius: 8, backgroundColor: '#F1F5F9' },
  active: { backgroundColor: '#0284C7' },
  activeText: { color: '#fff', fontWeight: '700' },
});
