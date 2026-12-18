/**
 * 사용자가 실제 OCR 값을 수정한 사례로 로컬 보정 규칙을 학습한다.
 * 같은 기구·지표·원본 숫자에서 반복 확인된 값만 제안하며 원본과 보정 출처를 유지한다.
 */

import { readPreference, writePreference } from '@/db/preferences-store';
import { getPreferences } from '@/db/preferences';
import type { ParsedWorkoutDraft, WorkoutSessionInput } from '@/types/workout';

const storageKey = 'gymscan.ocr-corrections.v1';
type Rule = { value: number; count: number };
type Rules = Record<string, Rule>;

/** 저장된 보정값과 관측 횟수를 검증한다. 손상된 규칙이 OCR 화면으로 전달되지 않도록 한다. */
async function loadRules(): Promise<Rules> {
  const raw = await readPreference(storageKey);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, rule]) => rule && typeof rule === 'object' && Number.isFinite(rule.value) && rule.value >= 0 && Number.isSafeInteger(rule.count) && rule.count > 0));
  } catch {
    return {};
  }
}

/** 설정 화면에서 사용자가 초기화를 선택하면 모든 개인 보정 규칙을 제거한다. */
export async function clearOcrCorrections(): Promise<void> {
  await writePreference(storageKey, '{}');
}

/**
 * 신규 촬영의 낮은 신뢰도 지표를 사용자가 실제로 수정했을 때만 규칙을 학습한다.
 * 기구·지표·원본 인식값을 키로 사용하며, 학습 제안을 거부하면 잘못된 규칙을 삭제한다.
 * 아무 규칙도 바뀌지 않았다면 저장소에 다시 쓰지 않는다.
 */
export async function learnOcrCorrections(draft: ParsedWorkoutDraft, saved: WorkoutSessionInput): Promise<void> {
  if (!(await getPreferences()).learnOcr || !draft.rawOcrText || draft.equipmentType !== saved.equipmentType) return;
  const rules = await loadRules();
  let changed = false;
  for (const field of draft.lowConfidenceFields) {
    const displayed = draft.metrics[field];
    const original = draft.originalMetrics?.[field] ?? displayed;
    const value = saved.metrics[field];
    if (original == null || value == null || displayed === value) continue;
    const key = `${saved.equipmentType}:${field}:${original}`;
    if (original === value) {
      if (rules[key]) { delete rules[key]; changed = true; }
      continue;
    }
    const previous = rules[key];
    rules[key] = { value, count: previous?.value === value ? previous.count + 1 : 1 };
    changed = true;
  }
  if (changed) await writePreference(storageKey, JSON.stringify(rules));
}

/** 두 번 이상 일치한 수정 규칙만 적용하되 확인 필요 상태를 유지한다. 적용 전 원본 값도 보관하여 이후의 사용자 수정에 활용한다. */
export async function applyOcrCorrections(draft: ParsedWorkoutDraft): Promise<ParsedWorkoutDraft> {
  if (!draft.lowConfidenceFields.length || !(await getPreferences()).learnOcr) return draft;
  const rules = await loadRules();
  let corrected: ParsedWorkoutDraft | null = null;
  for (const field of draft.lowConfidenceFields) {
    const value = draft.metrics[field];
    const rule = value == null ? undefined : rules[`${draft.equipmentType}:${field}:${value}`];
    if (rule && rule.count >= 2) {
      corrected ??= { ...draft, metrics: { ...draft.metrics }, fieldSources: { ...draft.fieldSources }, originalMetrics: draft.originalMetrics ?? draft.metrics };
      corrected.metrics[field] = rule.value;
      corrected.fieldSources[field] = 'learned';
    }
  }
  return corrected ?? draft;
}
