/**
 * 운동 요약 탭의 조회 및 표시를 담당한다.
 * 최소 통계 스냅샷을 공통으로 사용하여 최근 7일, 주간 목표, 월별 달력 및 기구별 기록의 기준을 일치시킨다.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WeeklyActivityChart, WorkoutCalendar } from '@/components/WorkoutSummaryVisuals';
import { ProgressDashboard } from '@/components/ProgressDashboard';
import { AccentColor, BorderColor, BottomTabInset, MaxContentWidth } from '@/constants/theme';
import { listWorkoutStatsInRange } from '@/db/workout-repository';
import { getPreferences, type WorkoutPreferences } from '@/db/preferences';
import { recentWeekStart, summarizeWorkouts } from '@/analytics/workout-stats';
import { equipmentLabels } from '@/constants/workout';
import type { EquipmentType, WorkoutStatsRecord } from '@/types/workout';

/** 요약 카드에서 초 단위 운동 시간을 읽기 쉬운 한국어 시간·분 형식으로 표시한다. */
function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}시간 ${minutes}분` : `${minutes}분`;
}

/**
 * 운동 요약 화면의 데이터 조회를 담당한다.
 * 기록 전체의 최소 통계 데이터와 설정을 한 번 조회한 뒤 그래프, 목표, 개인 기록, 달력에 공유한다.
 * 화면을 벗어났거나 더 최신 요청이 시작됐다면 이전 조회 결과는 버린다.
 */
export default function ExploreScreen() {
  const [snapshot, setSnapshot] = useState<{ records: WorkoutStatsRecord[]; now: Date; preferences: WorkoutPreferences } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const loadSummary = useCallback(async () => {
    const version = ++requestVersion.current;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const now = new Date();
      const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const [records, preferences] = await Promise.all([listWorkoutStatsInRange(new Date('0001-01-01T00:00:00Z'), nextMonth), getPreferences()]);
      if (version === requestVersion.current) setSnapshot({ records, now, preferences });
    } catch (error) {
      if (version !== requestVersion.current) return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : '운동 요약을 불러오지 못했습니다.'
      );
    } finally {
      if (version === requestVersion.current) setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSummary();
      return () => { requestVersion.current++; };
    }, [loadSummary])
  );

  const derived = useMemo(() => {
    if (!snapshot) return null;
    const start = recentWeekStart(snapshot.now);
    const records = snapshot.records.filter((record) => Date.parse(record.exercisedAt) <= snapshot.now.getTime());
    const recent = records.filter((record) => Date.parse(record.exercisedAt) >= start.getTime());
    const summary = summarizeWorkouts(recent);
    const equipmentEntries = (Object.entries(summary.equipmentCounts) as [EquipmentType, number][]).sort((a, b) => b[1] - a[1]);
    return { start, records, recent, summary, equipmentEntries };
  }, [snapshot]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.page}>
          <Text style={styles.title}>운동 요약</Text>
          <Text style={styles.subtitle}>오늘을 포함한 최근 7일</Text>

          {isLoading ? (
            <ActivityIndicator style={styles.loader} color={AccentColor} />
          ) : errorMessage ? (
            <View style={styles.messageCard}>
              <Text style={styles.errorText}>{errorMessage}</Text>
              <Pressable onPress={() => void loadSummary()}>
                <Text style={styles.retryText}>다시 불러오기</Text>
              </Pressable>
            </View>
          ) : derived && snapshot ? (
            <>
              <View style={styles.cardGrid}>
                <SummaryCard label="운동 횟수" value={`${derived.summary.count}회`} />
                <SummaryCard label="운동 시간" value={formatDuration(derived.summary.durationSeconds)} />
                <SummaryCard label="소모 칼로리" value={`${Math.round(derived.summary.calories)} kcal`} />
                <SummaryCard label="총 거리" value={`${derived.summary.distanceKm.toFixed(2)} km`} />
              </View>

              <WeeklyActivityChart records={derived.recent} start={derived.start} />
              <ProgressDashboard records={derived.records} preferences={snapshot.preferences} now={snapshot.now} />
              <WorkoutCalendar records={snapshot.records} today={snapshot.now} />

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>기구별 횟수</Text>
                {derived.equipmentEntries.length > 0 ? (
                  derived.equipmentEntries.map(([equipment, count]) => (
                    <View style={styles.equipmentItem} key={equipment}>
                      <View style={styles.equipmentRow}>
                        <Text style={styles.equipmentLabel}>{equipmentLabels[equipment]}</Text>
                        <Text style={styles.equipmentCount}>{count}회</Text>
                      </View>
                      <View style={styles.equipmentTrack}>
                        <View style={[styles.equipmentBar, { width: `${100 * count / derived.summary.count}%` }]} />
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptyText}>최근 7일에 저장된 운동이 없습니다.</Text>
                )}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** 단일 지표의 제목과 집계값을 표시하는 요약 카드다. */
function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={styles.cardValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: BottomTabInset + 24,
  },
  page: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: 14,
  },
  title: {
    color: '#0F172A',
    fontSize: 26,
    fontWeight: '700',
  },
  subtitle: {
    color: '#64748B',
    fontSize: 14,
    marginBottom: 0,
  },
  loader: {
    marginTop: 48,
  },
  cardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryCard: {
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: 92,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BorderColor,
    justifyContent: 'space-between',
  },
  cardLabel: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
  cardValue: {
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '800',
  },
  section: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  sectionTitle: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  equipmentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  equipmentItem: { gap: 6 },
  equipmentTrack: { height: 8, borderRadius: 4, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  equipmentBar: { height: 8, borderRadius: 4, backgroundColor: '#0284C7' },
  equipmentLabel: {
    color: '#334155',
    fontSize: 14,
  },
  equipmentCount: {
    color: '#0284C7',
    fontSize: 14,
    fontWeight: '700',
  },
  emptyText: {
    color: '#64748B',
    fontSize: 14,
  },
  messageCard: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    gap: 10,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 14,
  },
  retryText: {
    color: '#0369A1',
    fontWeight: '700',
  },
});
