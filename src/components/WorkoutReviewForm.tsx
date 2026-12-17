import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { parseDurationToSeconds } from '@/ocr/workout-parser';
import type {
  EquipmentType,
  MetricFieldKey,
  ParsedWorkoutDraft,
  WorkoutMetrics,
  WorkoutSessionInput,
} from '@/types/workout';

interface WorkoutReviewFormProps {
  draft: ParsedWorkoutDraft;
  croppedImageUri: string | null;
  defaultExercisedAt: string;
  defaultMemo?: string | null;
  submitLabel?: string;
  isSaving?: boolean;
  saveError?: string | null;
  onClearSaveError?: () => void;
  onSave: (input: WorkoutSessionInput) => Promise<void> | void;
  onCancel: () => void;
}

const EQUIPMENT_OPTIONS: { value: EquipmentType; label: string }[] = [
  { value: 'treadmill', label: '런닝머신' },
  { value: 'stair_climber', label: '천국의 계단' },
  { value: 'cycle', label: '실내 사이클' },
  { value: 'elliptical', label: '일립티컬' },
  { value: 'rower', label: '로잉머신' },
  { value: 'other', label: '기타' },
];

interface FieldMeta {
  key: MetricFieldKey;
  label: string;
  unit: string;
  placeholder: string;
  keyboardType: 'default' | 'numeric' | 'decimal-pad';
}

const METRIC_FIELDS_BY_KEY: Record<MetricFieldKey, FieldMeta> = {
  durationSeconds: {
    key: 'durationSeconds',
    label: '운동 시간',
    unit: 'MM:SS',
    placeholder: '30:00',
    keyboardType: 'default',
  },
  distanceKm: {
    key: 'distanceKm',
    label: '거리',
    unit: 'km',
    placeholder: '0.00',
    keyboardType: 'decimal-pad',
  },
  caloriesKcal: {
    key: 'caloriesKcal',
    label: '칼로리',
    unit: 'kcal',
    placeholder: '0',
    keyboardType: 'numeric',
  },
  speedKmh: {
    key: 'speedKmh',
    label: '속도',
    unit: 'km/h',
    placeholder: '0.0',
    keyboardType: 'decimal-pad',
  },
  inclinePercent: {
    key: 'inclinePercent',
    label: '경사도',
    unit: '%',
    placeholder: '0.0',
    keyboardType: 'decimal-pad',
  },
  floors: {
    key: 'floors',
    label: '층수',
    unit: '층',
    placeholder: '0',
    keyboardType: 'numeric',
  },
  steps: {
    key: 'steps',
    label: '스텝 수',
    unit: 'steps',
    placeholder: '0',
    keyboardType: 'numeric',
  },
  spm: {
    key: 'spm',
    label: '분당 스텝',
    unit: 'SPM',
    placeholder: '0',
    keyboardType: 'numeric',
  },
  rpm: {
    key: 'rpm',
    label: 'RPM',
    unit: 'rpm',
    placeholder: '0',
    keyboardType: 'numeric',
  },
  level: {
    key: 'level',
    label: '레벨',
    unit: 'Lv',
    placeholder: '0',
    keyboardType: 'numeric',
  },
  watts: {
    key: 'watts',
    label: '파워',
    unit: 'W',
    placeholder: '0',
    keyboardType: 'numeric',
  },
  heartRateBpm: {
    key: 'heartRateBpm',
    label: '심박수',
    unit: 'bpm',
    placeholder: '0',
    keyboardType: 'numeric',
  },
};

const EQUIPMENT_FIELD_ORDER: Record<EquipmentType, MetricFieldKey[]> = {
  treadmill: [
    'durationSeconds',
    'distanceKm',
    'caloriesKcal',
    'speedKmh',
    'inclinePercent',
    'heartRateBpm',
    'level',
  ],
  stair_climber: [
    'durationSeconds',
    'floors',
    'steps',
    'spm',
    'caloriesKcal',
    'level',
    'heartRateBpm',
    'watts',
  ],
  cycle: [
    'durationSeconds',
    'distanceKm',
    'caloriesKcal',
    'rpm',
    'level',
    'watts',
    'speedKmh',
    'heartRateBpm',
  ],
  elliptical: [
    'durationSeconds',
    'distanceKm',
    'caloriesKcal',
    'rpm',
    'level',
    'inclinePercent',
    'watts',
    'heartRateBpm',
  ],
  rower: [
    'durationSeconds',
    'distanceKm',
    'caloriesKcal',
    'spm',
    'watts',
    'level',
    'heartRateBpm',
  ],
  other: [
    'durationSeconds',
    'distanceKm',
    'caloriesKcal',
    'floors',
    'steps',
    'speedKmh',
    'inclinePercent',
    'spm',
    'rpm',
    'level',
    'watts',
    'heartRateBpm',
  ],
};

/**
 * 초 단위 운동 시간을 `MM:SS` 또는 `HH:MM:SS` 문자열로 포맷합니다.
 */
function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * 폼 초기화 시 각 운동 지표의 문자열 값을 생성합니다.
 */
function formatMetricInitial(
  key: MetricFieldKey,
  metrics: WorkoutMetrics
): string {
  const value = metrics[key];
  if (value === null) return '';
  if (key === 'durationSeconds') return formatDuration(value);
  return String(value);
}

/**
 * 사용자가 수정한 문자열 입력을 해당 지표의 숫자 값으로 파싱합니다.
 */
function parseFieldInput(key: MetricFieldKey, raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (key === 'durationSeconds') {
    const parsed = parseDurationToSeconds(trimmed);
    if (parsed !== null) return parsed;
    const asMinutes = Number(trimmed);
    return Number.isFinite(asMinutes) && asMinutes > 0
      ? Math.round(asMinutes * 60)
      : null;
  }

  const normalized = trimmed.replace(/,/g, '.');
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;

  if (
    key === 'floors' ||
    key === 'steps' ||
    key === 'spm' ||
    key === 'rpm' ||
    key === 'level' ||
    key === 'watts' ||
    key === 'heartRateBpm'
  ) {
    return Math.round(num);
  }
  return num;
}

/**
 * OCR로 추출된 운동 기구와 지표 초안을 사용자가 확인·수정하고 SQLite에 저장하는 폼 컴포넌트입니다.
 */
export function WorkoutReviewForm({
  draft,
  croppedImageUri,
  defaultExercisedAt,
  defaultMemo = null,
  submitLabel = '기록 저장',
  isSaving = false,
  saveError = null,
  onClearSaveError,
  onSave,
  onCancel,
}: WorkoutReviewFormProps) {
  const [equipmentType, setEquipmentType] = useState<EquipmentType>(
    draft.equipmentType
  );
  const [fieldTexts, setFieldTexts] = useState<Record<MetricFieldKey, string>>(
    () => ({
      durationSeconds: formatMetricInitial('durationSeconds', draft.metrics),
      distanceKm: formatMetricInitial('distanceKm', draft.metrics),
      caloriesKcal: formatMetricInitial('caloriesKcal', draft.metrics),
      speedKmh: formatMetricInitial('speedKmh', draft.metrics),
      inclinePercent: formatMetricInitial('inclinePercent', draft.metrics),
      floors: formatMetricInitial('floors', draft.metrics),
      steps: formatMetricInitial('steps', draft.metrics),
      spm: formatMetricInitial('spm', draft.metrics),
      rpm: formatMetricInitial('rpm', draft.metrics),
      level: formatMetricInitial('level', draft.metrics),
      watts: formatMetricInitial('watts', draft.metrics),
      heartRateBpm: formatMetricInitial('heartRateBpm', draft.metrics),
    })
  );
  const [reviewedFields, setReviewedFields] = useState<Set<MetricFieldKey>>(
    () => new Set()
  );
  const [exercisedAt, setExercisedAt] = useState(defaultExercisedAt);
  const [memo, setMemo] = useState(defaultMemo ?? '');
  const [showAllFields, setShowAllFields] = useState(false);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const lowConfidenceSet = useMemo(
    () =>
      new Set(
        draft.lowConfidenceFields.filter((f) => !reviewedFields.has(f))
      ),
    [draft.lowConfidenceFields, reviewedFields]
  );

  const visibleFields = useMemo(() => {
    const primaryKeys = EQUIPMENT_FIELD_ORDER[equipmentType];
    const allKeys = Object.keys(METRIC_FIELDS_BY_KEY) as MetricFieldKey[];
    const extraPopulated = allKeys.filter(
      (k) =>
        !primaryKeys.includes(k) &&
        (fieldTexts[k].trim().length > 0 || lowConfidenceSet.has(k))
    );
    const orderedKeys = showAllFields
      ? [...primaryKeys, ...allKeys.filter((k) => !primaryKeys.includes(k))]
      : [...primaryKeys, ...extraPopulated];

    return orderedKeys.map((k) => METRIC_FIELDS_BY_KEY[k]);
  }, [equipmentType, fieldTexts, lowConfidenceSet, showAllFields]);

  /** 특정 지표 입력값 변경 시 검증 오류를 초기화하고 확인 완료 상태로 전환합니다. */
  const handleFieldChange = (key: MetricFieldKey, value: string) => {
    setValidationError(null);
    onClearSaveError?.();
    setFieldTexts((prev) => ({ ...prev, [key]: value }));
    setReviewedFields((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  /** 입력값을 검증·변환한 뒤 상위 저장 콜백(`onSave`)을 호출합니다. */
  const handleSave = async () => {
    const metrics: WorkoutMetrics = {
      durationSeconds: parseFieldInput(
        'durationSeconds',
        fieldTexts.durationSeconds
      ),
      distanceKm: parseFieldInput('distanceKm', fieldTexts.distanceKm),
      caloriesKcal: parseFieldInput('caloriesKcal', fieldTexts.caloriesKcal),
      speedKmh: parseFieldInput('speedKmh', fieldTexts.speedKmh),
      inclinePercent: parseFieldInput(
        'inclinePercent',
        fieldTexts.inclinePercent
      ),
      floors: parseFieldInput('floors', fieldTexts.floors),
      steps: parseFieldInput('steps', fieldTexts.steps),
      spm: parseFieldInput('spm', fieldTexts.spm),
      rpm: parseFieldInput('rpm', fieldTexts.rpm),
      level: parseFieldInput('level', fieldTexts.level),
      watts: parseFieldInput('watts', fieldTexts.watts),
      heartRateBpm: parseFieldInput('heartRateBpm', fieldTexts.heartRateBpm),
    };

    const hasAnyMetric = Object.values(metrics).some((val) => val !== null);
    if (!hasAnyMetric) {
      setValidationError('최소 하나 이상의 운동 지표를 입력해 주세요.');
      return;
    }

    await onSave({
      equipmentType,
      metrics,
      exercisedAt: exercisedAt.trim() || new Date().toISOString(),
      croppedImageUri,
      rawOcrText: draft.rawOcrText,
      lowConfidenceFields: Array.from(lowConfidenceSet),
      memo: memo.trim() || null,
    });
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.title}>운동 기록 확인 및 수정</Text>
        <Text style={styles.subtitle}>
          LED 인식 값이나 빈 항목을 확인한 뒤 저장하세요.
        </Text>
      </View>

      {croppedImageUri ? (
        <Image
          source={{ uri: croppedImageUri }}
          style={styles.previewImage}
          resizeMode="contain"
        />
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>운동 기구</Text>
        <View style={styles.chipRow}>
          {EQUIPMENT_OPTIONS.map((option) => {
            const active = equipmentType === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  setEquipmentType(option.value);
                  onClearSaveError?.();
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionLabel}>추출된 운동 지표</Text>
          {equipmentType !== 'other' ? (
            <Pressable onPress={() => setShowAllFields((prev) => !prev)}>
              <Text style={styles.toggleText}>
                {showAllFields ? '주요 항목만 보기' : '모든 항목 보기'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.grid}>
          {visibleFields.map((field) => {
            const isLowConfidence = lowConfidenceSet.has(field.key);
            const isLedInferred = draft.fieldSources[field.key] === 'led_inferred';
            return (
              <View
                key={field.key}
                style={[
                  styles.fieldCard,
                  isLowConfidence && styles.fieldCardLowConf,
                ]}
              >
                <View style={styles.fieldLabelRow}>
                  <Text style={styles.fieldLabel}>{field.label}</Text>
                  {isLedInferred ? (
                    <Text style={styles.inferredBadge}>LED 보정</Text>
                  ) : isLowConfidence ? (
                    <Text style={styles.lowConfBadge}>확인 필요</Text>
                  ) : null}
                </View>
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.input}
                    value={fieldTexts[field.key]}
                    onChangeText={(text) => handleFieldChange(field.key, text)}
                    placeholder={field.placeholder}
                    placeholderTextColor="#9CA3AF"
                    keyboardType={field.keyboardType}
                    autoCorrect={false}
                  />
                  <Text style={styles.unitText}>{field.unit}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>운동 일시</Text>
        <TextInput
          style={styles.dateInput}
          value={exercisedAt}
          onChangeText={(value) => {
            setExercisedAt(value);
            onClearSaveError?.();
          }}
          placeholder="YYYY-MM-DDTHH:mm:ss.sssZ"
          placeholderTextColor="#9CA3AF"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>메모</Text>
        <TextInput
          style={styles.memoInput}
          value={memo}
          onChangeText={(value) => {
            setMemo(value);
            onClearSaveError?.();
          }}
          placeholder="컨디션, 인터벌 구간 등을 간단히 남겨보세요"
          placeholderTextColor="#9CA3AF"
          multiline
        />
      </View>

      {draft.rawOcrText ? (
        <View style={styles.section}>
          <Pressable onPress={() => setShowRawOcr((prev) => !prev)}>
            <Text style={styles.toggleText}>
              {showRawOcr ? 'OCR 원문 숨기기' : 'OCR 원문 보기 (디버그)'}
            </Text>
          </Pressable>
          {showRawOcr ? (
            <View style={styles.rawBox}>
              <Text style={styles.rawText}>{draft.rawOcrText}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {validationError ? (
        <Text style={styles.errorText}>{validationError}</Text>
      ) : null}
      {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          style={[styles.button, styles.cancelButton]}
          onPress={onCancel}
          disabled={isSaving}
        >
          <Text style={styles.cancelButtonText}>취소</Text>
        </Pressable>
        <Pressable
          style={[styles.button, styles.saveButton]}
          onPress={() => void handleSave()}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>{submitLabel}</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  header: {
    gap: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
  },
  previewImage: {
    width: '100%',
    height: 170,
    borderRadius: 12,
    backgroundColor: '#0F172A',
  },
  section: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#0284C7',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  fieldCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  fieldCardLowConf: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  fieldLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  lowConfBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  inferredBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0369A1',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    paddingVertical: 2,
  },
  unitText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  dateInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  memoInput: {
    minHeight: 72,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    fontSize: 14,
    color: '#0F172A',
    textAlignVertical: 'top',
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0284C7',
  },
  rawBox: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 12,
  },
  rawText: {
    fontSize: 12,
    color: '#E2E8F0',
    fontFamily: 'monospace',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  button: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#E2E8F0',
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#334155',
  },
  saveButton: {
    backgroundColor: '#0284C7',
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
