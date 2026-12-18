/**
 * 로컬 운동 기록의 가상화 목록을 표시한다.
 * 페이지 추가 조회, 수정·삭제, Health Connect 전송 상태 및 빈 목록·오류 상태를 전달받는다.
 */

import { memo, useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { BottomTabInset } from '@/constants/theme';
import type { WorkoutSessionRecord } from '@/types/workout';
import { equipmentLabels, formatClockDuration } from '@/constants/workout';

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
  onHealthExport?: (session: WorkoutSessionRecord) => void;
  syncingSessionId?: number | null;
}

/** 실제 기록된 지표만 목록에 표시한다. 빈 값은 생략하고 0은 유효한 기록으로 취급한다. */
function buildMetricSummary(item: WorkoutSessionRecord): string[] {
  const parts: string[] = [];
  const { metrics } = item;
  if (metrics.durationSeconds !== null) parts.push(`시간 ${formatClockDuration(metrics.durationSeconds) || '-'}`);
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

/**
 * 목록의 개별 운동 카드다. 동일한 기록과 콜백은 memo를 통해 렌더링을 재사용한다.
 * Health Connect 전송 중에는 수정·삭제·재전송을 잠근다.
 */
const WorkoutSessionCard = memo(function WorkoutSessionCard({ item, disabled, isSyncing, onEdit, onDelete, onHealthExport }: {
  item: WorkoutSessionRecord;
  disabled: boolean;
  isSyncing: boolean;
  onEdit: WorkoutSessionListProps['onEdit'];
  onDelete: WorkoutSessionListProps['onDelete'];
  onHealthExport?: WorkoutSessionListProps['onHealthExport'];
}) {
  const summaryParts = buildMetricSummary(item);
  return (
    <View style={styles.sessionCard}>
      <View style={styles.sessionTop}>
        <Text style={styles.sessionEquipment}>
          {equipmentLabels[item.equipmentType]}
        </Text>
        <View style={styles.sessionActions}>
          <Pressable disabled={disabled} onPress={() => onEdit(item)} accessibilityRole="button">
            <Text style={styles.editText}>수정</Text>
          </Pressable>
          <Pressable disabled={disabled} onPress={() => onDelete(item.id)} accessibilityRole="button">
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
      {onHealthExport ? (
        <Pressable
          style={styles.healthExportButton}
          disabled={disabled}
          accessibilityRole="button"
          onPress={() => onHealthExport(item)}
        >
          <Text style={styles.editText}>
            {isSyncing
              ? '전송 중…'
              : item.healthSyncedAt && item.healthSyncedAt >= item.updatedAt
                ? 'Health Connect 전송 완료 · 다시 보내기'
                : 'Health Connect로 보내기'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});

/** FlatList의 가상화와 페이지 추가 조회, 빈 상태 및 오류 표시를 관리한다. */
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
  onHealthExport,
  syncingSessionId,
}: WorkoutSessionListProps) {
  const renderItem = useCallback(({ item }: ListRenderItemInfo<WorkoutSessionRecord>) => (
    <WorkoutSessionCard item={item} disabled={syncingSessionId != null} isSyncing={syncingSessionId === item.id}
      onEdit={onEdit} onDelete={onDelete} onHealthExport={onHealthExport} />
  ), [onEdit, onDelete, onHealthExport, syncingSessionId]);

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
          renderItem={renderItem}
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
  healthExportButton: {
    alignSelf: 'flex-start',
    paddingVertical: 10,
  },
});
