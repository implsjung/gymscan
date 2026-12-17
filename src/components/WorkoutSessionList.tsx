import React, { memo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { BottomTabInset } from '@/constants/theme';
import type { EquipmentType, WorkoutSessionRecord } from '@/types/workout';

const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  treadmill: '런닝머신',
  stair_climber: '천국의 계단',
  cycle: '실내 사이클',
  elliptical: '일립티컬',
  rower: '로잉머신',
  other: '기타',
};

interface WorkoutSessionListProps {
  sessions: WorkoutSessionRecord[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onLoadMore: () => void;
  onEdit: (session: WorkoutSessionRecord) => void;
  onDelete: (id: number) => void;
}

function formatSeconds(seconds: number | null): string {
  if (seconds === null) return '-';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function buildMetricSummary(item: WorkoutSessionRecord): string[] {
  const parts: string[] = [];
  const { metrics } = item;
  if (metrics.durationSeconds !== null) parts.push(`시간 ${formatSeconds(metrics.durationSeconds)}`);
  if (metrics.floors !== null) parts.push(`${metrics.floors}층`);
  if (metrics.steps !== null) parts.push(`${metrics.steps}스텝`);
  if (metrics.distanceKm !== null) parts.push(`${metrics.distanceKm} km`);
  if (metrics.caloriesKcal !== null) parts.push(`${metrics.caloriesKcal} kcal`);
  if (metrics.speedKmh !== null) parts.push(`속도 ${metrics.speedKmh}`);
  if (metrics.inclinePercent !== null) parts.push(`경사 ${metrics.inclinePercent}%`);
  if (metrics.spm !== null) parts.push(`${metrics.spm} SPM`);
  if (metrics.rpm !== null) parts.push(`${metrics.rpm} RPM`);
  if (metrics.level !== null) parts.push(`Lv.${metrics.level}`);
  if (metrics.watts !== null) parts.push(`${metrics.watts} W`);
  if (metrics.heartRateBpm !== null) parts.push(`${metrics.heartRateBpm} bpm`);
  return parts;
}

function WorkoutSessionListView({
  sessions,
  isLoading,
  isLoadingMore,
  hasMore,
  errorMessage,
  onRetry,
  onLoadMore,
  onEdit,
  onDelete,
}: WorkoutSessionListProps) {
  return (
    <>
      {errorMessage ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable onPress={onRetry} accessibilityRole="button">
            <Text style={styles.retryText}>다시 시도</Text>
          </Pressable>
        </View>
      ) : null}

      {isLoading && sessions.length === 0 ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color="#0284C7" />
        </View>
      ) : (
        <FlatList
          data={sessions}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          onEndReached={() => {
            if (hasMore) onLoadMore();
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>
                {errorMessage ? '기록을 불러오지 못했습니다' : '아직 운동 기록이 없습니다'}
              </Text>
              <Text style={styles.emptyText}>
                {errorMessage
                  ? '저장소 상태를 확인한 뒤 다시 시도해 주세요.'
                  : '계기판을 촬영하거나 직접 입력해 운동을 기록해 보세요.'}
              </Text>
            </View>
          }
          ListFooterComponent={
            isLoadingMore ? (
              <ActivityIndicator style={styles.footerLoader} color="#0284C7" />
            ) : undefined
          }
          renderItem={({ item }) => {
            const summaryParts = buildMetricSummary(item);
            return (
              <View style={styles.sessionCard}>
                <View style={styles.sessionTop}>
                  <Text style={styles.sessionEquipment}>
                    {EQUIPMENT_LABELS[item.equipmentType]}
                  </Text>
                  <View style={styles.sessionActions}>
                    <Pressable onPress={() => onEdit(item)} accessibilityRole="button">
                      <Text style={styles.editText}>수정</Text>
                    </Pressable>
                    <Pressable onPress={() => onDelete(item.id)} accessibilityRole="button">
                      <Text style={styles.deleteText}>삭제</Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={styles.sessionDate}>
                  {new Date(item.exercisedAt).toLocaleString()}
                </Text>
                <Text style={styles.sessionMetrics}>
                  {summaryParts.length > 0 ? summaryParts.join(' · ') : '기록된 지표 없음'}
                </Text>
                {item.memo ? <Text style={styles.sessionMemo}>{item.memo}</Text> : null}
              </View>
            );
          }}
        />
      )}
    </>
  );
}

export const WorkoutSessionList = memo(WorkoutSessionListView);

const styles = StyleSheet.create({
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: BottomTabInset + 24,
    gap: 10,
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerLoader: {
    paddingVertical: 18,
  },
  errorBox: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  errorText: {
    flex: 1,
    color: '#B91C1C',
    fontSize: 13,
  },
  retryText: {
    color: '#0369A1',
    fontWeight: '700',
    fontSize: 13,
  },
  emptyBox: {
    marginHorizontal: 16,
    padding: 24,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  sessionCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  sessionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sessionEquipment: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  sessionActions: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  editText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0284C7',
  },
  deleteText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },
  sessionDate: {
    fontSize: 12,
    color: '#64748B',
  },
  sessionMetrics: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    marginTop: 4,
  },
  sessionMemo: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
  },
});
