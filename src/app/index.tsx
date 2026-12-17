import React, { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutCamera } from '@/components/WorkoutCamera';
import { WorkoutReviewForm } from '@/components/WorkoutReviewForm';
import { WorkoutSessionList } from '@/components/WorkoutSessionList';
import { MaxContentWidth } from '@/constants/theme';
import {
  createWorkoutSession,
  deleteWorkoutSession,
  updateWorkoutSession,
} from '@/db/workout-repository';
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

/** 촬영 진입, 검토 초안, 저장 기록 목록을 연결하는 홈 화면입니다. */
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

  useFocusEffect(
    useCallback(() => {
      void reload();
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

  const handleSaveDraft = async (input: WorkoutSessionInput) => {
    setIsSaving(true);
    clearError();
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
      await reload();
    } catch (error) {
      reportError(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = useCallback(async (id: number) => {
    clearError();
    try {
      await deleteWorkoutSession(id);
      await reload();
    } catch (error) {
      reportError(error);
    }
  }, [clearError, reload, reportError]);

  const handleOpenDraft = (draft: ParsedWorkoutDraft) => {
    clearError();
    setEditingSessionId(null);
    setActiveImageUri(null);
    setActiveMemo(null);
    setActiveExercisedAt(new Date().toISOString());
    setActiveDraft(draft);
  };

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
    setIsCameraOpen(false);
  };

  const handleCancelDraft = () => {
    setEditingSessionId(null);
    setActiveDraft(null);
    setActiveImageUri(null);
    setActiveMemo(null);
    clearError();
  };

  if (isCameraOpen) {
    return (
      <WorkoutCamera
        onCancel={() => setIsCameraOpen(false)}
        onManualEntry={() => {
          setIsCameraOpen(false);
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
            submitLabel={editingSessionId !== null ? '수정 저장' : '기록 저장'}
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
          <Text style={styles.brandBadge}>GYMSCAN · LED OCR</Text>
          <Text style={styles.heroTitle}>운동기구 계기판 스캐너</Text>
          <Text style={styles.heroSubtitle}>
            런닝머신·천국의 계단·사이클 계기판을 촬영해 운동 기록을 남겨보세요.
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
              <Text style={styles.sampleButtonText}>런닝머신 샘플</Text>
            </Pressable>
            <Pressable
              style={styles.sampleButton}
              onPress={() => handleOpenDraft(buildSampleStairClimberDraft())}
            >
              <Text style={styles.sampleButtonText}>스텝밀 샘플</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>저장된 운동 기록 ({totalCount})</Text>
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
});
