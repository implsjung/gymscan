import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutCamera } from '@/components/WorkoutCamera';
import { WorkoutReviewForm } from '@/components/WorkoutReviewForm';
import { BottomTabInset, MaxContentWidth } from '@/constants/theme';
import {
  createWorkoutSession,
  deleteWorkoutSession,
  listWorkoutSessions,
  updateWorkoutSession,
} from '@/db/workout-repository';
import { adaptMlKitResultToOcrBlocks } from '@/ocr/mlkit-adapter';
import { parseWorkoutOcrBlocks } from '@/ocr/workout-parser';
import type {
  EquipmentType,
  ParsedWorkoutDraft,
  WorkoutSessionInput,
  WorkoutSessionRecord,
} from '@/types/workout';

const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  treadmill: '런닝머신',
  stair_climber: '천국의 계단',
  cycle: '실내 사이클',
  elliptical: '일립티컬',
  rower: '로잉머신',
  other: '기타',
};

/**
 * 런닝머신 LED 계기판(분리된 시간 토큰 포함) 테스트용 샘플 초안을 생성합니다.
 */
function buildSampleTreadmillDraft(): ParsedWorkoutDraft {
  const blocks = adaptMlKitResultToOcrBlocks([
    { text: 'TIME', frame: { left: 40, top: 20, width: 80, height: 24 }, confidence: 0.96 },
    { text: '35', frame: { left: 36, top: 52, width: 42, height: 42 }, confidence: 0.72 },
    { text: ':', frame: { left: 82, top: 52, width: 10, height: 42 }, confidence: 0.65 },
    { text: '2O', frame: { left: 96, top: 52, width: 44, height: 42 }, confidence: 0.48 },
    { text: 'DIST', frame: { left: 200, top: 20, width: 80, height: 24 }, confidence: 0.95 },
    { text: '5.42', frame: { left: 196, top: 52, width: 95, height: 42 }, confidence: 0.92 },
    { text: 'CAL', frame: { left: 360, top: 20, width: 70, height: 24 }, confidence: 0.94 },
    { text: '410', frame: { left: 356, top: 52, width: 80, height: 42 }, confidence: 0.95 },
    { text: 'SPEED', frame: { left: 40, top: 140, width: 90, height: 24 }, confidence: 0.95 },
    { text: '9.2 km/h', frame: { left: 36, top: 172, width: 130, height: 40 }, confidence: 0.91 },
    { text: 'INCLINE', frame: { left: 220, top: 140, width: 100, height: 24 }, confidence: 0.94 },
    { text: '3.0', frame: { left: 228, top: 172, width: 70, height: 40 }, confidence: 0.89 },
  ]);
  return parseWorkoutOcrBlocks(blocks);
}

/**
 * 천국의 계단(스텝밀) LED 계기판 테스트용 샘플 초안을 생성합니다.
 */
function buildSampleStairClimberDraft(): ParsedWorkoutDraft {
  const blocks = adaptMlKitResultToOcrBlocks([
    { text: 'STEPMILL', frame: { left: 20, top: 10, width: 160, height: 26 }, confidence: 0.95 },
    { text: 'TIME', frame: { left: 20, top: 50, width: 70, height: 22 }, confidence: 0.95 },
    { text: '2S:lO', frame: { left: 20, top: 80, width: 100, height: 38 }, confidence: 0.61 },
    { text: 'FLOORS', frame: { left: 160, top: 50, width: 90, height: 22 }, confidence: 0.94 },
    { text: '68', frame: { left: 170, top: 80, width: 60, height: 38 }, confidence: 0.93 },
    { text: 'CAL', frame: { left: 290, top: 50, width: 60, height: 22 }, confidence: 0.95 },
    { text: '315', frame: { left: 285, top: 80, width: 70, height: 38 }, confidence: 0.94 },
    { text: 'SPM', frame: { left: 20, top: 140, width: 65, height: 22 }, confidence: 0.93 },
    { text: '72', frame: { left: 25, top: 170, width: 55, height: 36 }, confidence: 0.9 },
    { text: 'LEVEL', frame: { left: 160, top: 140, width: 80, height: 22 }, confidence: 0.92 },
    { text: '10', frame: { left: 175, top: 170, width: 50, height: 36 }, confidence: 0.91 },
  ]);
  return parseWorkoutOcrBlocks(blocks);
}

/**
 * 직접 입력을 위한 빈 운동 기록 초안을 생성합니다.
 */
function buildEmptyDraft(): ParsedWorkoutDraft {
  return parseWorkoutOcrBlocks([]);
}

/**
 * 초 단위 운동 시간을 목록 카드 표시용 `MM:SS` 또는 `HH:MM:SS` 문자열로 변환합니다.
 */
function formatSeconds(seconds: number | null): string {
  if (seconds === null) return '-';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * 저장된 운동 기록에서 값이 존재하는 지표만 골라 요약 문자열 배열을 생성합니다.
 */
function buildMetricSummary(item: WorkoutSessionRecord): string[] {
  const parts: string[] = [];
  const { metrics } = item;

  if (metrics.durationSeconds !== null) {
    parts.push(`시간 ${formatSeconds(metrics.durationSeconds)}`);
  }
  if (metrics.floors !== null) {
    parts.push(`${metrics.floors}층`);
  }
  if (metrics.steps !== null) {
    parts.push(`${metrics.steps}스텝`);
  }
  if (metrics.distanceKm !== null) {
    parts.push(`${metrics.distanceKm} km`);
  }
  if (metrics.caloriesKcal !== null) {
    parts.push(`${metrics.caloriesKcal} kcal`);
  }
  if (metrics.speedKmh !== null) {
    parts.push(`속도 ${metrics.speedKmh}`);
  }
  if (metrics.inclinePercent !== null) {
    parts.push(`경사 ${metrics.inclinePercent}%`);
  }
  if (metrics.spm !== null) {
    parts.push(`${metrics.spm} SPM`);
  }
  if (metrics.rpm !== null) {
    parts.push(`${metrics.rpm} RPM`);
  }
  if (metrics.level !== null) {
    parts.push(`Lv.${metrics.level}`);
  }
  if (metrics.watts !== null) {
    parts.push(`${metrics.watts} W`);
  }
  if (metrics.heartRateBpm !== null) {
    parts.push(`${metrics.heartRateBpm} bpm`);
  }
  return parts;
}

/**
 * 계기판 촬영 진입, 샘플 테스트, 운동 기록 목록 조회 및 삭제를 담당하는 메인 홈 화면입니다.
 */
export default function HomeScreen() {
  const [sessions, setSessions] = useState<WorkoutSessionRecord[]>([]);
  const [activeDraft, setActiveDraft] = useState<ParsedWorkoutDraft | null>(null);
  const [activeImageUri, setActiveImageUri] = useState<string | null>(null);
  const [activeExercisedAt, setActiveExercisedAt] = useState(
    () => new Date().toISOString()
  );
  const [activeMemo, setActiveMemo] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<number | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  /** 저장소에서 운동 기록 목록을 다시 불러옵니다. */
  const loadSessions = useCallback(async () => {
    const rows = await listWorkoutSessions();
    setSessions(rows);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listWorkoutSessions().then((rows) => {
      if (!cancelled) {
        setSessions(rows);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** 검토 폼에서 전달된 운동 기록을 생성 또는 수정하고 목록을 새로고침합니다. */
  const handleSaveDraft = async (input: WorkoutSessionInput) => {
    setIsSaving(true);
    try {
      if (editingSessionId !== null) {
        await updateWorkoutSession(editingSessionId, input);
      } else {
        await createWorkoutSession(input);
      }
      setActiveDraft(null);
      setActiveImageUri(null);
      setActiveMemo(null);
      setEditingSessionId(null);
      await loadSessions();
    } finally {
      setIsSaving(false);
    }
  };

  /** 선택한 운동 기록을 삭제하고 목록을 새로고침합니다. */
  const handleDelete = async (id: number) => {
    await deleteWorkoutSession(id);
    await loadSessions();
  };

  /** 샘플 또는 빈 초안으로 검토 폼을 엽니다. */
  const handleOpenDraft = (draft: ParsedWorkoutDraft) => {
    setEditingSessionId(null);
    setActiveImageUri(null);
    setActiveMemo(null);
    setActiveExercisedAt(new Date().toISOString());
    setActiveDraft(draft);
  };

  /** 저장된 기존 운동 기록을 수정 모드로 검토 폼에 엽니다. */
  const handleEditSession = (session: WorkoutSessionRecord) => {
    setEditingSessionId(session.id);
    setActiveImageUri(session.croppedImageUri);
    setActiveExercisedAt(session.exercisedAt);
    setActiveMemo(session.memo);
    setActiveDraft({
      equipmentType: session.equipmentType,
      metrics: session.metrics,
      lowConfidenceFields: session.lowConfidenceFields,
      rawOcrText: session.rawOcrText,
      fieldSources: {},
    });
  };

  /** 카메라 OCR 인식이 완료되면 결과를 검토 폼 상태로 전환합니다. */
  const handleRecognized = (
    draft: ParsedWorkoutDraft,
    imageUri: string,
    capturedAt: string
  ) => {
    setEditingSessionId(null);
    setActiveImageUri(imageUri);
    setActiveMemo(null);
    setActiveExercisedAt(capturedAt);
    setActiveDraft(draft);
    setIsCameraOpen(false);
  };

  /** 검토 폼 작성을 취소하고 메인 목록으로 돌아갑니다. */
  const handleCancelDraft = () => {
    setEditingSessionId(null);
    setActiveDraft(null);
    setActiveImageUri(null);
    setActiveMemo(null);
  };

  if (isCameraOpen) {
    return (
      <WorkoutCamera
        onCancel={() => setIsCameraOpen(false)}
        onManualEntry={() => {
          setIsCameraOpen(false);
          handleOpenDraft(buildEmptyDraft());
        }}
        onRecognized={handleRecognized}
      />
    );
  }

  if (activeDraft) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.pageWrapper}>
          <WorkoutReviewForm
            draft={activeDraft}
            croppedImageUri={activeImageUri}
            defaultExercisedAt={activeExercisedAt}
            defaultMemo={activeMemo}
            submitLabel={editingSessionId !== null ? '수정 저장' : '기록 저장'}
            isSaving={isSaving}
            onSave={handleSaveDraft}
            onCancel={handleCancelDraft}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.pageWrapper}>
        <View style={styles.hero}>
          <Text style={styles.brandBadge}>GYMSCAN · LED OCR</Text>
          <Text style={styles.heroTitle}>운동기구 계기판 스캐너</Text>
          <Text style={styles.heroSubtitle}>
            런닝머신·천국의 계단·사이클 LED 창을 촬영하면 시간, 거리, 층수,
            칼로리를 자동으로 읽어 기록합니다.
          </Text>

          <View style={styles.primaryActions}>
            <Pressable
              style={styles.scanButton}
              onPress={() => setIsCameraOpen(true)}
            >
              <Text style={styles.scanButtonText}>계기판 촬영하기</Text>
            </Pressable>

            <Pressable
              style={styles.manualButton}
              onPress={() => handleOpenDraft(buildEmptyDraft())}
            >
              <Text style={styles.manualButtonText}>직접 입력</Text>
            </Pressable>
          </View>

          <View style={styles.sampleRow}>
            <Pressable
              style={styles.sampleButton}
              onPress={() => handleOpenDraft(buildSampleTreadmillDraft())}
            >
              <Text style={styles.sampleButtonText}>런닝머신 LED 테스트</Text>
            </Pressable>
            <Pressable
              style={styles.sampleButton}
              onPress={() => handleOpenDraft(buildSampleStairClimberDraft())}
            >
              <Text style={styles.sampleButtonText}>천국의 계단 테스트</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>저장된 운동 기록 ({sessions.length})</Text>
          <Text style={styles.storageHint}>
            {Platform.OS === 'web' ? '웹 메모리 저장소' : '로컬 SQLite'}
          </Text>
        </View>

        <FlatList
          data={sessions}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>아직 운동 기록이 없습니다</Text>
              <Text style={styles.emptyText}>
                위 버튼으로 계기판을 촬영하거나 샘플 테스트로 바로 기록해 보세요.
              </Text>
            </View>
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
                    <Pressable onPress={() => handleEditSession(item)}>
                      <Text style={styles.editText}>수정</Text>
                    </Pressable>
                    <Pressable onPress={() => void handleDelete(item.id)}>
                      <Text style={styles.deleteText}>삭제</Text>
                    </Pressable>
                  </View>
                </View>

                <Text style={styles.sessionDate}>
                  {new Date(item.exercisedAt).toLocaleString()}
                </Text>

                <Text style={styles.sessionMetrics}>
                  {summaryParts.length > 0
                    ? summaryParts.join(' · ')
                    : '기록된 지표 없음'}
                </Text>

                {item.memo ? (
                  <Text style={styles.sessionMemo}>{item.memo}</Text>
                ) : null}
              </View>
            );
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  pageWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  hero: {
    margin: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#0F172A',
    gap: 10,
  },
  brandBadge: {
    alignSelf: 'flex-start',
    fontSize: 11,
    fontWeight: '700',
    color: '#38BDF8',
    letterSpacing: 0.8,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#CBD5E1',
  },
  primaryActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  scanButton: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#0284C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  manualButton: {
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  sampleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sampleButton: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sampleButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#93C5FD',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  listTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  storageHint: {
    fontSize: 12,
    color: '#64748B',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: BottomTabInset + 24,
    gap: 10,
  },
  emptyBox: {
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
