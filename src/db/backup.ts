/**
 * 운동 기록을 CSV 및 버전 있는 JSON으로 직렬화하고 유효한 JSON을 로컬 저장소에 복원한다.
 * 파일 내부 데이터 검증과 중복 식별을 수행하며 외부 연동 ID나 기기별 사진 경로를 복원하지 않는다.
 */

import { createWorkoutSession, listWorkoutSessionsInRange } from './workout-repository';
import { equipmentLabels } from '@/constants/workout';
import type { MetricFieldKey, WorkoutMetrics, WorkoutSessionInput } from '@/types/workout';

// 백업 형식의 열 순서를 고정한다. CSV, JSON 검증, 중복 비교 모두 이 순서를 사용한다.
const fields: MetricFieldKey[] = [
  'durationSeconds', 'distanceKm', 'caloriesKcal', 'speedKmh', 'inclinePercent',
  'floors', 'steps', 'spm', 'rpm', 'level', 'watts', 'heartRateBpm',
];

/** 저장된 운동 기록 전체를 조회한다. 백업은 통계와 달리 OCR 원문과 메모가 필요하다. */
async function allWorkoutRecords() {
  return listWorkoutSessionsInRange(new Date(0), new Date('9999-12-31T00:00:00Z'));
}

/** CSV 문자열의 따옴표와 줄바꿈을 이스케이프하고 스프레드시트에서 수식으로 해석될 수 있는 텍스트를 보호한다. */
function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** 열 이름, 운동 데이터, 메모를 UTF-8 CSV 텍스트로 변환한다. BOM을 추가하여 한글 인코딩 호환성을 높인다. */
export async function exportCsv(): Promise<string> {
  const records = await allWorkoutRecords();
  const rows = [['exercisedAt', 'equipmentType', ...fields, 'memo'].map(csvCell).join(',')];
  for (const record of records) {
    rows.push([record.exercisedAt, record.equipmentType, ...fields.map((key) => record.metrics[key]), record.memo].map(csvCell).join(','));
  }
  return '\uFEFF' + rows.join('\r\n');
}

/** 기기별 경로와 외부 연동 ID를 제외한 이동 가능한 운동 데이터만 백업 객체로 구성한다. */
function toBackupRecord(record: WorkoutSessionInput): WorkoutSessionInput {
  return {
    equipmentType: record.equipmentType,
    metrics: record.metrics,
    exercisedAt: record.exercisedAt,
    memo: record.memo ?? null,
    rawOcrText: record.rawOcrText,
    lowConfidenceFields: record.lowConfidenceFields,
    croppedImageUri: null,
  };
}

/** 버전 번호와 운동 기록을 포함하는 JSON 백업 텍스트를 생성한다. */
export async function exportBackup(): Promise<string> {
  return JSON.stringify({ version: 1, records: (await allWorkoutRecords()).map(toBackupRecord) }, null, 2);
}

/**
 * 복원 파일에서 읽은 값은 신뢰할 수 없는 데이터이므로 저장 전에 기구, 날짜, 지표 구조를 검증한다.
 * 숫자는 유한한 0 이상의 값 또는 null이어야 하며 이미지 경로와 외부 ID는 복원하지 않는다.
 */
function validateRecord(value: unknown): WorkoutSessionInput {
  if (!value || typeof value !== 'object') throw new Error('운동 기록 형식 오류');
  const record = value as WorkoutSessionInput;
  if (!Object.hasOwn(equipmentLabels, record.equipmentType) || typeof record.exercisedAt !== 'string' ||
      !Number.isFinite(Date.parse(record.exercisedAt)) || !record.metrics || typeof record.metrics !== 'object') {
    throw new Error('운동 기록의 일시 또는 기구 유형이 올바르지 않습니다.');
  }
  const metrics = {} as WorkoutMetrics;
  for (const key of fields) {
    const metric = record.metrics[key];
    if (metric !== null && (typeof metric !== 'number' || !Number.isFinite(metric) || metric < 0)) throw new Error(`잘못된 운동 지표: ${key}`);
    metrics[key] = metric;
  }
  return {
    equipmentType: record.equipmentType,
    exercisedAt: new Date(record.exercisedAt).toISOString(),
    metrics,
    memo: typeof record.memo === 'string' ? record.memo : null,
    rawOcrText: typeof record.rawOcrText === 'string' ? record.rawOcrText : '',
    lowConfidenceFields: Array.isArray(record.lowConfidenceFields) ? record.lowConfidenceFields.filter((field) => fields.includes(field)) : [],
    croppedImageUri: null,
  };
}

/** 저장소 ID와 무관하게 운동 일시, 기구, 지표, 메모로 중복 여부를 비교할 수 있는 키를 생성한다. */
function identity(record: WorkoutSessionInput): string {
  return JSON.stringify([Date.parse(record.exercisedAt), record.equipmentType, ...fields.map((field) => record.metrics[field]), record.memo ?? null]);
}

/**
 * 백업 파일 전체를 먼저 검증한 뒤 기존 기록과 중복되지 않는 데이터를 순서대로 저장한다.
 * 복원 과정에 오류가 발생해도 다음 복원 시 이미 저장된 기록은 중복 생성하지 않는다.
 */
export async function restoreBackup(text: string): Promise<number> {
  const backup = JSON.parse(text) as { version: number; records: unknown[] } | null;
  if (!backup || backup.version !== 1 || !Array.isArray(backup.records)) throw new Error('지원하지 않는 백업 형식입니다.');
  const records = backup.records.map(validateRecord);
  const existing = new Set((await allWorkoutRecords()).map(identity));
  let count = 0;
  for (const record of records) {
    const id = identity(record);
    if (existing.has(id)) continue;
    await createWorkoutSession(record);
    existing.add(id);
    count++;
  }
  return count;
}
