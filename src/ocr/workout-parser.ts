/**
 * 계기판 OCR 블록을 운동 기구와 운동 지표로 구조화하는 규칙 기반 파서다.
 * 단위, 공간 근접도, LED 숫자 보정의 우선순위를 적용하고 불확실한 값을 사용자 확인 대상으로 표시한다.
 */

import type {
  EquipmentType,
  FieldExtractionSource,
  MetricFieldKey,
  OcrBlock,
  OcrBoundingBox,
  ParsedWorkoutDraft,
  WorkoutMetrics,
} from '../types/workout';

const ALL_METRIC_FIELDS: MetricFieldKey[] = [
  'durationSeconds',
  'distanceKm',
  'caloriesKcal',
  'speedKmh',
  'inclinePercent',
  'floors',
  'steps',
  'spm',
  'rpm',
  'level',
  'watts',
  'heartRateBpm',
];

// 영문 약어와 한글 라벨을 각 운동 지표에 매핑한다.
const LABEL_PATTERNS: Record<MetricFieldKey, RegExp> = {
  durationSeconds: /\b(TIME|DURATION|ELAPSED|TIMER)\b|시간|운동\s*시간/i,
  distanceKm: /\b(DIST(?:ANCE)?|KM(?!\s*\/)|MILE?S?)\b|거리/i,
  caloriesKcal: /\b(CAL(?:ORIES)?|KCAL|ENERGY)\b|칼로리|열량/i,
  speedKmh: /\b(SPEED|SPD|VEL(?:OCITY)?|KM\/H|KPH)\b|속도/i,
  inclinePercent: /\b(INCL(?:INE)?|GRADE|SLOPE|ELEV(?:ATION)?)\b|경사/i,
  floors: /\b(FLOORS?|FLRS?|FLR|STORIES)\b|층수|층/i,
  steps: /\b(STEPS?|STPS?)\b|스텝수?|걸음/i,
  spm: /\b(SPM|STEPS?\s*\/\s*MIN|STEP\s*RATE)\b|분당\s*스텝/i,
  rpm: /\b(RPM|CADENCE)\b/i,
  level: /\b(LEV(?:EL)?|LVL|RES(?:ISTANCE)?|INTENSITY)\b|레벨|강도|단계/i,
  watts: /\b(WATTS?|WATT|PWR|POWER)\b|와트|파워/i,
  heartRateBpm: /\b(PULSE|HR|HEART\s*RATE|BPM)\b|심박/i,
};

// 지표별 현실적인 허용 범위를 지정해 이상치 숫자를 걸러낸다.
const FIELD_BOUNDS: Record<
  Exclude<MetricFieldKey, 'durationSeconds'>,
  { min: number; max: number }
> = {
  distanceKm: { min: 0.01, max: 200 },
  caloriesKcal: { min: 1, max: 5000 },
  speedKmh: { min: 0.5, max: 35 },
  inclinePercent: { min: 0, max: 40 },
  floors: { min: 1, max: 1000 },
  steps: { min: 1, max: 50000 },
  spm: { min: 10, max: 240 },
  rpm: { min: 10, max: 220 },
  level: { min: 1, max: 50 },
  watts: { min: 5, max: 2000 },
  heartRateBpm: { min: 40, max: 230 },
};

const MIN_OCR_CONFIDENCE = 0.55;

interface ExtractedValue {
  field: MetricFieldKey;
  value: number;
  blockId: string;
  source: FieldExtractionSource;
  lowConfidence: boolean;
}

/**
 * 7세그먼트 LED 디스플레이에서 자주 발생하는 숫자/시간 오인식 문자를 보정한다.
 * 라벨 텍스트가 아닌 숫자 값 후보에만 적용해야 한다.
 */
export function normalizeLedNumberToken(raw: string): string {
  return raw
    .trim()
    .replace(/[OoDdQ]/g, '0')
    .replace(/[Il|!i]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss$]/g, '5')
    .replace(/[Gb]/g, '6')
    .replace(/[B]/g, '8')
    .replace(/[gq]/g, '9')
    .replace(/[,·•]/g, '.')
    .replace(/;/g, ':');
}

/**
 * `MM:SS` 또는 `HH:MM:SS` 형식의 시간 문자열(LED 노이즈 포함)을 총 초(seconds)로 변환한다.
 */
export function parseDurationToSeconds(raw: string): number | null {
  const cleaned = normalizeLedNumberToken(raw).replace(/\s+/g, '');
  const hmsMatch = cleaned.match(/^(\d{1,2}):([0-5]\d):([0-5]\d)$/);
  if (hmsMatch) {
    const hours = Number(hmsMatch[1]);
    const minutes = Number(hmsMatch[2]);
    const seconds = Number(hmsMatch[3]);
    return hours * 3600 + minutes * 60 + seconds;
  }

  const msMatch = cleaned.match(/^(\d{1,3}):([0-5]\d)$/);
  if (msMatch) {
    const minutes = Number(msMatch[1]);
    const seconds = Number(msMatch[2]);
    return minutes * 60 + seconds;
  }

  return null;
}

/**
 * 문자열에서 LED 보정 후 첫 번째 숫자(정수/실수)를 추출한다.
 */
function parseNumericToken(raw: string): number | null {
  const cleaned = normalizeLedNumberToken(raw);
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

/**
 * 추출된 값이 해당 운동 지표의 허용 범위 안에 있는지 검사한다.
 */
function isWithinFieldBounds(field: MetricFieldKey, value: number): boolean {
  if (field === 'durationSeconds') {
    return value > 0 && value <= 12 * 3600;
  }
  const bounds = FIELD_BOUNDS[field];
  return value >= bounds.min && value <= bounds.max;
}

const LED_VALUE_CHAR_CLASS = '[0-9OoDdQIl|!iZzSs$GbBgq.,·•:;]';
// 고정된 정규식은 OCR 블록마다 생성하지 않고 모듈 초기화 시 재사용한다.
const VALUE_BLOCK_PATTERN = new RegExp(
  `^[-+]?${LED_VALUE_CHAR_CLASS}[${LED_VALUE_CHAR_CLASS.slice(1, -1)}\\s]*(?:km\\/h|kph|km|kcal|cal|bpm|rpm|spm|flr|floors?|steps?|watts?|w|%)?$`,
  'i'
);
const LED_FRAGMENT_PATTERN = new RegExp(`^${LED_VALUE_CHAR_CLASS}+$`);
const LED_TIME_PATTERN = new RegExp(`(${LED_VALUE_CHAR_CLASS}{1,3}[:;]${LED_VALUE_CHAR_CLASS}{2}(?:[:;]${LED_VALUE_CHAR_CLASS}{2})?)`);

/**
 * 텍스트 블록이 라벨 없이 순수한 숫자/시간/단위 값으로만 구성되어 있는지 판별한다.
 */
function isPurelyValueBlock(text: string): boolean {
  const stripped = text.trim();
  if (!stripped) return false;
  if (/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(normalizeLedNumberToken(stripped))) {
    return true;
  }
  return VALUE_BLOCK_PATTERN.test(stripped);
}

/**
 * 텍스트가 7세그먼트 LED 숫자 또는 구분자 조각인지 확인한다.
 */
function isLedFragment(text: string): boolean {
  const stripped = text.trim();
  if (!stripped) return false;
  return LED_FRAGMENT_PATTERN.test(stripped);
}

/**
 * 두 바운딩 박스를 모두 감싸는 하나의 합집합 바운딩 박스를 반환한다.
 */
function mergeBoxes(a: OcrBoundingBox, b: OcrBoundingBox): OcrBoundingBox {
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  const right = Math.max(a.right, b.right);
  const bottom = Math.max(a.bottom, b.bottom);
  const width = right - left;
  const height = bottom - top;
  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  };
}

/**
 * 같은 가로 행에서 분리되어 인식된 7세그먼트 LED 숫자 조각을 하나로 병합한다.
 * 예: `"35"` + `":"` + `"20"` → `"35:20"`, `"5"` + `"."` + `"42"` → `"5.42"`
 */
export function mergeAdjacentLedTokens(blocks: OcrBlock[]): OcrBlock[] {
  if (blocks.length <= 1) return blocks;

  const sorted = [...blocks].sort((a, b) => a.box.top - b.box.top);
  const rows: OcrBlock[][] = [];

  for (const block of sorted) {
    const targetRow = rows.find((row) => {
      const rep = row[0];
      const refHeight = Math.max(rep.box.height, block.box.height, 10);
      return Math.abs(rep.box.centerY - block.box.centerY) <= refHeight * 0.45;
    });
    if (targetRow) {
      targetRow.push(block);
    } else {
      rows.push([block]);
    }
  }

  const mergedAll: OcrBlock[] = [];

  for (const row of rows) {
    row.sort((a, b) => a.box.left - b.box.left);
    let current = row[0];

    for (let i = 1; i < row.length; i++) {
      const next = row[i];
      const refHeight = Math.max(current.box.height, next.box.height, 10);
      const gap = next.box.left - current.box.right;

      const bothFragments =
        isLedFragment(current.text) && isLedFragment(next.text);
      const hasPunctuation =
        /[:.;,·•]$/.test(current.text.trim()) ||
        /^[:.;,·•]/.test(next.text.trim());
      const maxGap = hasPunctuation ? refHeight * 0.75 : refHeight * 0.42;

      if (bothFragments && gap >= -refHeight * 0.25 && gap <= maxGap) {
        const minConf =
          typeof current.confidence === 'number' &&
          typeof next.confidence === 'number'
            ? Math.min(current.confidence, next.confidence)
            : (current.confidence ?? next.confidence);
        current = {
          id: current.id,
          text: `${current.text.trim()}${next.text.trim()}`,
          box: mergeBoxes(current.box, next.box),
          confidence: minConf,
        };
      } else {
        mergedAll.push(current);
        current = next;
      }
    }

    mergedAll.push(current);
  }

  return mergedAll;
}

/**
 * 특정 지표 라벨과 연결된 값에서 LED 콜론(`:`)이나 소수점(`.`) 누락을 복원한다.
 * 예: TIME 아래 `3520` → `35:20`, DIST 아래 `542` → `5.42`, SPEED 아래 `85` → `8.5`
 */
function inferLedValue(
  field: MetricFieldKey,
  rawText: string
): { value: number; inferred: boolean } | null {
  const cleaned = normalizeLedNumberToken(rawText).replace(/\s+/g, '');

  if (field === 'durationSeconds') {
    const direct = parseDurationToSeconds(cleaned);
    if (direct !== null && isWithinFieldBounds(field, direct)) {
      return { value: direct, inferred: false };
    }
    const digitsOnly = cleaned.replace(/[^0-9]/g, '');
    if (/^\d{4}$/.test(digitsOnly)) {
      const mm = Number(digitsOnly.slice(0, 2));
      const ss = Number(digitsOnly.slice(2, 4));
      if (ss < 60 && mm <= 180) {
        const total = mm * 60 + ss;
        if (isWithinFieldBounds(field, total)) {
          return { value: total, inferred: true };
        }
      }
    }
    if (/^\d{5,6}$/.test(digitsOnly)) {
      const splitIdx = digitsOnly.length - 4;
      const hh = Number(digitsOnly.slice(0, splitIdx));
      const mm = Number(digitsOnly.slice(splitIdx, splitIdx + 2));
      const ss = Number(digitsOnly.slice(splitIdx + 2));
      if (mm < 60 && ss < 60) {
        const total = hh * 3600 + mm * 60 + ss;
        if (isWithinFieldBounds(field, total)) {
          return { value: total, inferred: true };
        }
      }
    }
    return null;
  }

  const parsed = parseNumericToken(cleaned);
  if (parsed !== null && isWithinFieldBounds(field, parsed)) {
    return { value: parsed, inferred: false };
  }

  // LED 작은 소수점이 누락된 경우 허용 범위 기준으로 소수점을 복원한다.
  if (!cleaned.includes('.') && /^\d+$/.test(cleaned)) {
    if (field === 'distanceKm' && parsed !== null && parsed > 50) {
      const candidate = parsed / 100;
      if (isWithinFieldBounds(field, candidate)) {
        return { value: candidate, inferred: true };
      }
    }
    if (field === 'speedKmh' && parsed !== null && parsed > 35) {
      const candidate = parsed / 10;
      if (isWithinFieldBounds(field, candidate)) {
        return { value: candidate, inferred: true };
      }
    }
    if (field === 'inclinePercent' && parsed !== null && parsed > 40) {
      const candidate = parsed / 10;
      if (isWithinFieldBounds(field, candidate)) {
        return { value: candidate, inferred: true };
      }
    }
  }

  return null;
}

// 지표별 단위 패턴을 선언해 모든 OCR 블록에서 재사용한다.
const NUM_CAPTURE = `([0-9OoDdQIl|!iZzSs$GbBgq.,·•]+)`;
const UNIT_RULES: { field: MetricFieldKey; regex: RegExp }[] = [
  {
    field: 'speedKmh',
    regex: new RegExp(`${NUM_CAPTURE}\\s*(?:KM\\/H|KPH)\\b`, 'i'),
  },
  {
    field: 'distanceKm',
    regex: new RegExp(`${NUM_CAPTURE}\\s*KM\\b(?!\\s*\\/)`, 'i'),
  },
  {
    field: 'caloriesKcal',
    regex: new RegExp(`${NUM_CAPTURE}\\s*(?:KCAL|CAL)\\b`, 'i'),
  },
  {
    field: 'heartRateBpm',
    regex: new RegExp(`${NUM_CAPTURE}\\s*BPM\\b`, 'i'),
  },
  {
    field: 'rpm',
    regex: new RegExp(`${NUM_CAPTURE}\\s*RPM\\b`, 'i'),
  },
  {
    field: 'spm',
    regex: new RegExp(`${NUM_CAPTURE}\\s*(?:SPM|STEPS?\\/MIN)\\b`, 'i'),
  },
  {
    field: 'floors',
    regex: new RegExp(`${NUM_CAPTURE}\\s*(?:FLOORS?|FLRS?|층)\\b`, 'i'),
  },
  {
    field: 'steps',
    regex: new RegExp(`${NUM_CAPTURE}\\s*(?:STEPS?|스텝)\\b`, 'i'),
  },
  {
    field: 'watts',
    regex: new RegExp(`${NUM_CAPTURE}\\s*(?:WATTS?|W)\\b`, 'i'),
  },
  {
    field: 'inclinePercent',
    regex: new RegExp(`${NUM_CAPTURE}\\s*%`),
  },
];

/**
 * `KM/H`, `KCAL`, `KM`, `BPM`, `RPM`, `SPM`, `FLOORS`, `MM:SS`처럼
 * 단위나 시간 형식이 명시된 블록에서 값을 우선 추출한다.
 */
function extractByExplicitUnit(
  blocks: OcrBlock[],
  usedBlockIds: Set<string>
): ExtractedValue[] {
  const results: ExtractedValue[] = [];

  for (const block of blocks) {
    const text = block.text.trim();
    const lowConf =
      typeof block.confidence === 'number' &&
      block.confidence < MIN_OCR_CONFIDENCE;

    const timeToken = text.match(LED_TIME_PATTERN);
    if (timeToken) {
      const seconds = parseDurationToSeconds(timeToken[1]);
      if (seconds !== null && isWithinFieldBounds('durationSeconds', seconds)) {
        results.push({
          field: 'durationSeconds',
          value: seconds,
          blockId: block.id,
          source: 'unit',
          lowConfidence: lowConf,
        });
        usedBlockIds.add(block.id);
        continue;
      }
    }


    for (const rule of UNIT_RULES) {
      const match = text.match(rule.regex);
      if (!match) continue;
      const num = parseNumericToken(match[1]);
      if (num !== null && isWithinFieldBounds(rule.field, num)) {
        results.push({
          field: rule.field,
          value: num,
          blockId: block.id,
          source: 'unit',
          lowConfidence: lowConf,
        });
        usedBlockIds.add(block.id);
        break;
      }
    }
  }

  return results;
}

/**
 * 라벨 박스와 후보 숫자 박스 간의 공간적 근접도 점수를 계산한다.
 * 점수가 낮을수록 가까운 매칭이며, 허용 범위를 벗어나면 `Infinity`를 반환한다.
 */
function scoreLabelToValueBox(
  labelBox: OcrBoundingBox,
  valueBox: OcrBoundingBox
): number {
  const dx = valueBox.centerX - labelBox.centerX;
  const dy = valueBox.centerY - labelBox.centerY;
  const refSize = Math.max(labelBox.height, valueBox.height, 12);

  // 계기판에서 가장 흔한 배치: 라벨 아래, 오른쪽, 위 순서로 허용 범위를 판단한다.
  const isBelow =
    dy > 0 && Math.abs(dx) <= Math.max(labelBox.width, valueBox.width) * 1.6;
  const isRight = dx > 0 && Math.abs(dy) <= refSize * 1.1;
  const isAbove =
    dy < 0 && Math.abs(dx) <= Math.max(labelBox.width, valueBox.width) * 1.4;

  if (!isBelow && !isRight && !isAbove) {
    return Number.POSITIVE_INFINITY;
  }

  const maxAllowedDistance = refSize * 6.5;
  const euclidean = Math.hypot(dx, dy);
  if (euclidean > maxAllowedDistance) {
    return Number.POSITIVE_INFINITY;
  }

  if (isBelow) return euclidean * 1.0 + Math.abs(dx) * 0.4;
  if (isRight) return euclidean * 1.05 + Math.abs(dy) * 0.6;
  return euclidean * 1.25 + Math.abs(dx) * 0.5;
}

/**
 * 라벨 블록(`TIME`, `DIST`, `FLOORS` 등)과 인접한 값 블록을
 * 전역 최소 거리 점수 순으로 매칭해 인접 컬럼 간 값 뺏김을 방지한다.
 */
function extractByLabelProximity(
  blocks: OcrBlock[],
  alreadyMatchedFields: Set<MetricFieldKey>,
  usedBlockIds: Set<string>
): ExtractedValue[] {
  const results: ExtractedValue[] = [];
  const candidatePairs: { score: number; extracted: ExtractedValue }[] = [];
  // 값 블록과 라벨 후보를 처음 한 번만 분류하여 지표 및 라벨별 탐색에서 반복 정규식 검사를 줄인다.
  const unmatchedBlocks = blocks.filter((block) => !usedBlockIds.has(block.id));
  const valueBlocks = unmatchedBlocks.filter((block) => isPurelyValueBlock(block.text));
  const valueIds = new Set(valueBlocks.map((block) => block.id));
  const labels = unmatchedBlocks.filter((block) => !valueIds.has(block.id));

  for (const field of ALL_METRIC_FIELDS) {
    if (alreadyMatchedFields.has(field)) continue;

    const labelPattern = LABEL_PATTERNS[field];
    const labelBlocks = labels.filter((block) => labelPattern.test(block.text));
    if (labelBlocks.length === 0) continue;

    for (const labelBlock of labelBlocks) {
      // 1. 같은 블록 내부에 라벨과 값이 함께 있는 경우 (예: "DIST 4.25", "FLOORS 32")
      const strippedLabel = labelBlock.text.replace(labelPattern, ' ').trim();
      const inlineResult = inferLedValue(field, strippedLabel);
      if (inlineResult !== null) {
        const lowConf =
          inlineResult.inferred ||
          (typeof labelBlock.confidence === 'number' &&
            labelBlock.confidence < MIN_OCR_CONFIDENCE);
        candidatePairs.push({
          score: 0,
          extracted: {
            field,
            value: inlineResult.value,
            blockId: labelBlock.id,
            source: inlineResult.inferred ? 'led_inferred' : 'label_proximity',
            lowConfidence: lowConf,
          },
        });
        continue;
      }

      // 2. 주변에 분리된 숫자 블록을 좌표 거리 기준으로 탐색
      for (const candidate of valueBlocks) {
        const parsed = inferLedValue(field, candidate.text);
        if (parsed === null) continue;

        const score = scoreLabelToValueBox(labelBlock.box, candidate.box);
        if (!Number.isFinite(score)) continue;

        const lowConf =
          parsed.inferred ||
          (typeof candidate.confidence === 'number' &&
            candidate.confidence < MIN_OCR_CONFIDENCE) ||
          (typeof labelBlock.confidence === 'number' &&
            labelBlock.confidence < MIN_OCR_CONFIDENCE);

        candidatePairs.push({
          score: parsed.inferred ? score + 25 : score,
          extracted: {
            field,
            value: parsed.value,
            blockId: candidate.id,
            source: parsed.inferred ? 'led_inferred' : 'label_proximity',
            lowConfidence: lowConf,
          },
        });
      }
    }
  }

  // 전체 후보 쌍을 거리 점수 오름차순으로 정렬해 중복 없이 할당한다.
  candidatePairs.sort((a, b) => a.score - b.score);

  for (const pair of candidatePairs) {
    const { field, blockId } = pair.extracted;
    if (alreadyMatchedFields.has(field) || usedBlockIds.has(blockId)) {
      continue;
    }
    alreadyMatchedFields.add(field);
    usedBlockIds.add(blockId);
    results.push(pair.extracted);
  }

  return results;
}

/**
 * OCR 원문 키워드와 추출된 지표 조합을 바탕으로 운동 기구 종류를 추론한다.
 */
export function inferEquipmentType(
  rawText: string,
  metrics: WorkoutMetrics
): EquipmentType {
  if (
    metrics.floors !== null ||
    metrics.steps !== null ||
    metrics.spm !== null ||
    /STEP\s*MILL|CLIMB|STAIR|FLOORS?|STEPS\/MIN|천국의\s*계단|스텝밀|층수/i.test(
      rawText
    )
  ) {
    return 'stair_climber';
  }
  if (/ROWER|ROWING|CONCEPT\s*2|500M|로잉/i.test(rawText)) {
    return 'rower';
  }
  if (/ELLIPTICAL|CROSS\s*TRAINER|STRIDE|일립티컬/i.test(rawText)) {
    return 'elliptical';
  }
  if (
    metrics.inclinePercent !== null ||
    /INCLINE|TREADMILL|GRADE|런닝|트레드밀|경사/i.test(rawText)
  ) {
    return 'treadmill';
  }
  if (
    metrics.rpm !== null ||
    /RPM|CADENCE|CYCLE|BIKE|SPIN|사이클/i.test(rawText)
  ) {
    return 'cycle';
  }
  if (metrics.speedKmh !== null && metrics.distanceKm !== null) {
    return 'treadmill';
  }
  return 'other';
}

/**
 * 정규화된 OCR 블록 목록을 받아 구조화된 운동 기록 초안을 생성한다.
 * 분리된 7세그먼트 LED 토큰 병합, 오인식 문자 보정, 누락된 콜론/소수점 추론을 수행하며
 * 확인이 필요한 항목은 `lowConfidenceFields`에 포함한다.
 */
export function parseWorkoutOcrBlocks(rawBlocks: OcrBlock[]): ParsedWorkoutDraft {
  const blocks = mergeAdjacentLedTokens(rawBlocks);
  const rawOcrText = blocks.map((b) => b.text).join('\n');
  const usedBlockIds = new Set<string>();
  const matchedFields = new Set<MetricFieldKey>();

  const unitExtracted = extractByExplicitUnit(blocks, usedBlockIds);
  const dedupedUnit: ExtractedValue[] = [];
  for (const item of unitExtracted) {
    if (!matchedFields.has(item.field)) {
      matchedFields.add(item.field);
      dedupedUnit.push(item);
    }
  }

  const labelExtracted = extractByLabelProximity(
    blocks,
    matchedFields,
    usedBlockIds
  );

  const metrics: WorkoutMetrics = {
    durationSeconds: null,
    distanceKm: null,
    caloriesKcal: null,
    speedKmh: null,
    inclinePercent: null,
    floors: null,
    steps: null,
    spm: null,
    rpm: null,
    level: null,
    watts: null,
    heartRateBpm: null,
  };

  const fieldSources: Partial<Record<MetricFieldKey, FieldExtractionSource>> =
    {};
  const lowConfidenceSet = new Set<MetricFieldKey>();

  for (const item of [...dedupedUnit, ...labelExtracted]) {
    metrics[item.field] = item.value;
    fieldSources[item.field] = item.source;
    if (item.lowConfidence) {
      lowConfidenceSet.add(item.field);
    }
  }

  const equipmentType = inferEquipmentType(rawOcrText, metrics);

  // 기구별 핵심 지표가 비어 있으면 사용자가 빠르게 채울 수 있도록 확인 대상으로 표시한다.
  const coreFields: MetricFieldKey[] =
    equipmentType === 'stair_climber'
      ? ['durationSeconds', 'floors', 'caloriesKcal']
      : ['durationSeconds', 'distanceKm', 'caloriesKcal'];

  for (const core of coreFields) {
    if (metrics[core] === null) {
      lowConfidenceSet.add(core);
    }
  }

  return {
    equipmentType,
    metrics,
    lowConfidenceFields: Array.from(lowConfidenceSet),
    rawOcrText,
    fieldSources,
  };
}
