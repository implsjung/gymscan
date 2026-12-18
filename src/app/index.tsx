/**
 * GymScan 홈 화면은 촬영·직접 입력·검토·저장 기록 목록의 화면 상태를 연결한다.
 * 저장 후 선택적 외부 연동과 위젯 갱신을 실행하고, 화면 포커스 및 앱 활성화 시 최신 상태를 조회한다.
 */

import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Alert, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutCamera } from '@/components/WorkoutCamera';
import { WorkoutReviewForm } from '@/components/WorkoutReviewForm';
import { WorkoutSessionList } from '@/components/WorkoutSessionList';
import { AccentColor, BorderColor, MaxContentWidth, SurfaceColor } from '@/constants/theme';
import {
  createWorkoutSession,
  deleteWorkoutSession,
  updateWorkoutSession,
} from '@/db/workout-repository';
import { openHealthSettings } from '@/health/health-sync';
import { getPreferences } from '@/db/preferences';
import { queueHealthExport, retryPendingHealth } from '@/health/sync-queue';
import { learnOcrCorrections } from '@/ocr/correction-learning';
import { notifyGoalAchievement } from '@/notifications/reminders';
import { refreshWorkoutWidget } from '@/widgets/refresh-widget';
import { useWorkoutSessions } from '@/hooks/use-workout-sessions';
import { parseWorkoutOcrBlocks } from '@/ocr/workout-parser';
import {
  buildSampleStairClimberDraft,
  buildSampleTreadmillDraft,
} from '@/ocr/sample-workout-drafts';
import type {
  ParsedWorkoutDraft,
  WorkoutSessionInput,
  WorkoutSessionRecord,
} from '@/types/workout';

/** 촬영 진입, 검토 초안, 저장 기록 목록을 연결하는 홈 화면이다. */
export default function HomeScreen() {
  const {
    sessions,
    totalCount,
    hasMore,
    isLoading,
    isLoadingMore,
    errorMessage,
    reload,
    loadMore,
    clearError,
    reportError,
  } = useWorkoutSessions();

  const [autoSync, setAutoSync] = useState(true);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const refresh = () => {
        void reload();
        void getPreferences().then(async (preferences) => {
          if (!active) return;
          setAutoSync(preferences.autoSync);
          if (Platform.OS === 'android' && preferences.autoSync) {
            if (await retryPendingHealth() && active) await reload();
          }
        }).catch(() => {});
        void refreshWorkoutWidget().catch(() => {});
      };
      refresh();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => { active = false; subscription.remove(); };
    }, [reload])
  );

  const [activeDraft, setActiveDraft] = useState<ParsedWorkoutDraft | null>(null);
  const [activeImageUri, setActiveImageUri] = useState<string | null>(null);
  const [activeExercisedAt, setActiveExercisedAt] = useState(
    () => new Date().toISOString()
  );
  const [activeMemo, setActiveMemo] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<number | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [syncingSessionId, setSyncingSessionId] = useState<number | null>(null);
  const savingRef = useRef(false);
  const syncInProgress = useRef(false);
  const { scan } = useLocalSearchParams<{ scan?: string }>();
  const closeCamera = () => {
    setIsCameraOpen(false);
    if (scan === '1') router.setParams({ scan: '' });
  };

  /** 수동·자동 전송의 공통 진입점이다. 중복 요청을 차단하고 완료 후 기록 목록의 전송 상태를 갱신한다. */
  const handleHealthExport = useCallback(async (session: WorkoutSessionRecord) => {
    if (Platform.OS !== 'android' || syncInProgress.current) return;
    syncInProgress.current = true;
    setSyncingSessionId(session.id);
    try {
      const result = await queueHealthExport(session);
      if (!result.ok) {
        Alert.alert('Health Connect 전송 실패', result.message, [
          { text: '확인', style: 'cancel' },
          { text: 'Health Connect 설정', onPress: openHealthSettings },
        ]);
        return;
      }
      Alert.alert('Health Connect 전송 완료', '삼성 헬스에서 Health Connect 읽기 권한을 허용하면 운동 기록을 확인할 수 있습니다.');
    } catch (error) {
      Alert.alert('Health Connect 오류', error instanceof Error ? error.message : '다시 전송해 주세요.');
    } finally {
      await reload();
      syncInProgress.current = false;
      setSyncingSessionId(null);
    }
  }, [reload]);

  /**
   * 로컬 저장을 먼저 성공시킨 뒤 OCR 학습, 위젯 갱신, 목표 알림, Health Connect 전송을 실행한다.
   * ref는 상태가 화면에 반영되기 전에 연속 탭으로 같은 운동이 두 번 저장되는 것을 방지한다.
   */
  const handleSaveDraft = async (input: WorkoutSessionInput) => {
    if (savingRef.current || syncInProgress.current) return;
    savingRef.current = true;
    setIsSaving(true);
    clearError();
    try {
      const saved = editingSessionId !== null
        ? await updateWorkoutSession(editingSessionId, input)
        : await createWorkoutSession(input);
      if (!saved) throw new Error('저장된 운동 기록을 찾을 수 없습니다.');
      if (activeDraft && activeImageUri && editingSessionId === null) await learnOcrCorrections(activeDraft, input).catch(() => {});
      await Promise.allSettled([refreshWorkoutWidget(), notifyGoalAchievement()]);
      if (Platform.OS === 'android' && autoSync) await handleHealthExport(saved);
      else await reload();
      setActiveDraft(null);
      setActiveImageUri(null);
      setActiveMemo(null);
      setEditingSessionId(null);
    } catch (error) {
      reportError(error);
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  /** 로컬 기록과 관련 이미지 삭제 후 위젯과 목록을 갱신한다. */
  const handleDelete = useCallback(async (id: number) => {
    clearError();
    try {
      await deleteWorkoutSession(id);
      await refreshWorkoutWidget().catch(() => {});
      await reload();
    } catch (error) {
      reportError(error);
    }
  }, [clearError, reload, reportError]);

  /** 직접 입력 및 샘플 기록을 신규 운동 검토 화면으로 전환한다. */
  const handleOpenDraft = (draft: ParsedWorkoutDraft) => {
    clearError();
    setEditingSessionId(null);
    setActiveImageUri(null);
    setActiveMemo(null);
    setActiveExercisedAt(new Date().toISOString());
    setActiveDraft(draft);
  };

  /** 기존 로컬 기록을 동일한 ID로 수정할 수 있도록 검토 화면의 초기값을 구성한다. */
  const handleEditSession = useCallback((session: WorkoutSessionRecord) => {
    clearError();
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
  }, [clearError]);

  const handleRetry = useCallback(() => {
    void reload();
  }, [reload]);
  const handleLoadMore = useCallback(() => {
    void loadMore();
  }, [loadMore]);

  /** OCR이 완료된 사진, 파싱 결과, 촬영 일시를 검토 화면에 전달한다. */
  const handleRecognized = (
    draft: ParsedWorkoutDraft,
    imageUri: string,
    capturedAt: string
  ) => {
    clearError();
    setEditingSessionId(null);
    setActiveImageUri(imageUri);
    setActiveMemo(null);
    setActiveExercisedAt(capturedAt);
    setActiveDraft(draft);
    closeCamera();
  };

  const handleCancelDraft = () => {
    setEditingSessionId(null);
    setActiveDraft(null);
    setActiveImageUri(null);
    setActiveMemo(null);
    clearError();
  };

  if (isCameraOpen || scan === '1') {
    return (
      <WorkoutCamera
        onCancel={closeCamera}
        onManualEntry={() => {
          closeCamera();
          handleOpenDraft(parseWorkoutOcrBlocks([]));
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
            submitLabel={Platform.OS === 'android' && autoSync ? '저장 및 Health Connect 전송' : editingSessionId !== null ? '수정 저장' : '기록 저장'}
            isSaving={isSaving}
            saveError={errorMessage}
            onClearSaveError={clearError}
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
          <Text style={styles.brandBadge}>오늘의 운동</Text>
          <Text style={styles.heroTitle}>운동 기록을 시작해요</Text>
          <Text style={styles.heroSubtitle}>
            기구 화면을 촬영하면 운동 기록을 간편하게 저장할 수 있어요.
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
              onPress={() => handleOpenDraft(parseWorkoutOcrBlocks([]))}
            >
              <Text style={styles.manualButtonText}>직접 입력</Text>
            </Pressable>
          </View>
          <View style={styles.sampleRow}>
            <Pressable
              style={styles.sampleButton}
              onPress={() => handleOpenDraft(buildSampleTreadmillDraft())}
            >
            <Text style={styles.sampleButtonText}>런닝머신 예시</Text>
            </Pressable>
            <Pressable
              style={styles.sampleButton}
              onPress={() => handleOpenDraft(buildSampleStairClimberDraft())}
            >
            <Text style={styles.sampleButtonText}>스텝밀 예시</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>최근 기록</Text>
          <Text style={styles.recordCount}>{totalCount}개</Text>
          <Text style={styles.storageHint}>
            {Platform.OS === 'web' ? '브라우저 저장소' : '로컬 SQLite'}
          </Text>
        </View>

        <WorkoutSessionList
          sessions={sessions}
          isLoading={isLoading}
          isLoadingMore={isLoadingMore}
          hasMore={hasMore}
          errorMessage={errorMessage}
          onRetry={handleRetry}
          onLoadMore={handleLoadMore}
          onEdit={handleEditSession}
          onDelete={handleDelete}
          onHealthExport={Platform.OS === 'android' ? handleHealthExport : undefined}
          syncingSessionId={syncingSessionId}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  pageWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  hero: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 20,
    padding: 20,
    borderRadius: 24,
    backgroundColor: SurfaceColor,
    gap: 10,
  },
  brandBadge: {
    alignSelf: 'flex-start',
    fontSize: 13,
    fontWeight: '700',
    color: AccentColor,
    letterSpacing: 0.3,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#191F28',
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#6B7684',
  },
  primaryActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  scanButton: {
    flex: 1,
    height: 54,
    borderRadius: 16,
    backgroundColor: AccentColor,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  manualButton: {
    height: 54,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: SurfaceColor,
    borderWidth: 1,
    borderColor: BorderColor,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333D4B',
  },
  sampleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sampleButton: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EEF1F4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sampleButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4E5968',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  listTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#191F28',
    marginRight: 'auto',
  },
  recordCount: { color: '#6B7684', fontSize: 13, marginRight: 10 },
  storageHint: {
    fontSize: 12,
    color: '#64748B',
  },
});
