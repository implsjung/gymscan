import React, { useCallback, useState } from 'react';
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

import { MaxContentWidth } from '@/constants/theme';
import { listWorkoutSessions } from '@/db/workout-repository';
import type { EquipmentType, WorkoutSessionRecord } from '@/types/workout';

const PAGE_SIZE = 100;
const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  treadmill: '런닝머신',
  stair_climber: '천국의 계단',
  cycle: '실내 사이클',
  elliptical: '일립티컬',
  rower: '로잉머신',
  other: '기타',
};

interface WeeklySummary {
  workoutCount: number;
  durationSeconds: number;
  caloriesKcal: number;
  distanceKm: number;
  equipmentCounts: Partial<Record<EquipmentType, number>>;
}

function summarizeRecentWeek(sessions: WorkoutSessionRecord[]): WeeklySummary {
  const now = Date.now();
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const recent = sessions.filter((session) => {
    const exercisedAt = Date.parse(session.exercisedAt);
    return Number.isFinite(exercisedAt) && exercisedAt >= weekAgo && exercisedAt <= now;
  });

  return recent.reduce<WeeklySummary>(
    (summary, session) => {
      summary.workoutCount += 1;
      summary.durationSeconds += session.metrics.durationSeconds ?? 0;
      summary.caloriesKcal += session.metrics.caloriesKcal ?? 0;
      summary.distanceKm += session.metrics.distanceKm ?? 0;
      summary.equipmentCounts[session.equipmentType] =
        (summary.equipmentCounts[session.equipmentType] ?? 0) + 1;
      return summary;
    },
    {
      workoutCount: 0,
      durationSeconds: 0,
      caloriesKcal: 0,
      distanceKm: 0,
      equipmentCounts: {},
    }
  );
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}시간 ${minutes}분` : `${minutes}분`;
}

export default function ExploreScreen() {
  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const records: WorkoutSessionRecord[] = [];
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const page = await listWorkoutSessions(PAGE_SIZE, offset);
        records.push(...page);
        if (
          page.length < PAGE_SIZE ||
          (page.length > 0 && Date.parse(page[page.length - 1].exercisedAt) < cutoff)
        ) {
          break;
        }
      }
      setSummary(summarizeRecentWeek(records));
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : '운동 요약을 불러오지 못했습니다.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSummary();
    }, [loadSummary])
  );

  const equipmentEntries = Object.entries(summary?.equipmentCounts ?? {}) as [
    EquipmentType,
    number,
  ][];

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.page}>
          <Text style={styles.eyebrow}>GYMSCAN</Text>
          <Text style={styles.title}>최근 7일 운동 요약</Text>
          <Text style={styles.subtitle}>저장한 기록을 바탕으로 집계합니다.</Text>

          {isLoading ? (
            <ActivityIndicator style={styles.loader} color="#0284C7" />
          ) : errorMessage ? (
            <View style={styles.messageCard}>
              <Text style={styles.errorText}>{errorMessage}</Text>
              <Pressable onPress={() => void loadSummary()}>
                <Text style={styles.retryText}>다시 불러오기</Text>
              </Pressable>
            </View>
          ) : summary ? (
            <>
              <View style={styles.cardGrid}>
                <SummaryCard label="운동 횟수" value={`${summary.workoutCount}회`} />
                <SummaryCard label="운동 시간" value={formatDuration(summary.durationSeconds)} />
                <SummaryCard label="소모 칼로리" value={`${Math.round(summary.caloriesKcal)} kcal`} />
                <SummaryCard label="총 거리" value={`${summary.distanceKm.toFixed(2)} km`} />
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>기구별 횟수</Text>
                {equipmentEntries.length > 0 ? (
                  equipmentEntries.map(([equipment, count]) => (
                    <View style={styles.equipmentRow} key={equipment}>
                      <Text style={styles.equipmentLabel}>
                        {EQUIPMENT_LABELS[equipment]}
                      </Text>
                      <Text style={styles.equipmentCount}>{count}회</Text>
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
    backgroundColor: '#F8FAFC',
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    padding: 16,
  },
  page: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: 8,
  },
  eyebrow: {
    color: '#0284C7',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: '#0F172A',
    fontSize: 24,
    fontWeight: '800',
  },
  subtitle: {
    color: '#64748B',
    fontSize: 14,
    marginBottom: 12,
  },
  loader: {
    marginTop: 48,
  },
  cardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  summaryCard: {
    width: '47%',
    minHeight: 94,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
    marginTop: 14,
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
