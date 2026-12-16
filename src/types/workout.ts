/**
 * 지원하는 헬스장 유산소 운동 기구 종류입니다.
 */
export type EquipmentType =
  | 'treadmill'
  | 'stair_climber'
  | 'cycle'
  | 'elliptical'
  | 'rower'
  | 'other';

/**
 * 운동 기구 계기판에서 추출하는 지표 필드 키입니다.
 */
export type MetricFieldKey =
  | 'durationSeconds'
  | 'distanceKm'
  | 'caloriesKcal'
  | 'speedKmh'
  | 'inclinePercent'
  | 'floors'
  | 'steps'
  | 'spm'
  | 'rpm'
  | 'level'
  | 'watts'
  | 'heartRateBpm';

/**
 * 이미지 픽셀 좌표계 기준의 정규화된 2D 바운딩 박스입니다.
 */
export interface OcrBoundingBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

/**
 * 좌표 기반 운동 파서가 사용하는 정규화된 OCR 텍스트 블록입니다.
 */
export interface OcrBlock {
  id: string;
  text: string;
  box: OcrBoundingBox;
  /** OCR 엔진이 제공하는 신뢰도 점수([0, 1] 범위, 선택 값). */
  confidence?: number;
}

/**
 * 계기판에서 추출한 운동 지표(null은 미인식 또는 확인 필요 상태를 의미).
 */
export interface WorkoutMetrics {
  durationSeconds: number | null;
  distanceKm: number | null;
  caloriesKcal: number | null;
  speedKmh: number | null;
  inclinePercent: number | null;
  floors: number | null;
  steps: number | null;
  spm: number | null;
  rpm: number | null;
  level: number | null;
  watts: number | null;
  heartRateBpm: number | null;
}

/**
 * 각 지표 값이 어떤 방식으로 추출되었는지 나타냅니다.
 */
export type FieldExtractionSource = 'unit' | 'label_proximity' | 'led_inferred';

/**
 * 계기판 이미지의 OCR 블록을 파싱한 운동 기록 초안입니다.
 */
export interface ParsedWorkoutDraft {
  equipmentType: EquipmentType;
  metrics: WorkoutMetrics;
  /** 신뢰도가 낮거나 LED 추론/누락으로 사용자 확인이 필요한 필드 목록입니다. */
  lowConfidenceFields: MetricFieldKey[];
  /** 디버깅 및 파서 개선을 위해 보관하는 전체 OCR 원문입니다. */
  rawOcrText: string;
  /** UI 표시 및 디버깅을 위한 필드별 추출 출처입니다. */
  fieldSources: Partial<Record<MetricFieldKey, FieldExtractionSource>>;
}

/**
 * SQLite에 운동 기록을 생성하거나 수정할 때 전달하는 입력 데이터입니다.
 */
export interface WorkoutSessionInput {
  equipmentType: EquipmentType;
  metrics: WorkoutMetrics;
  /** ISO-8601 형식의 운동 일시(기본값은 촬영/현재 시각). */
  exercisedAt: string;
  /** 크롭된 계기판 이미지의 로컬 URI입니다. */
  croppedImageUri: string | null;
  /** 추후 파서 튜닝을 위해 저장하는 OCR 원문입니다. */
  rawOcrText: string;
  lowConfidenceFields: MetricFieldKey[];
  memo?: string | null;
}

/**
 * `workout_sessions` SQLite 테이블에 저장된 운동 기록 행입니다.
 */
export interface WorkoutSessionRecord extends WorkoutSessionInput {
  id: number;
  memo: string | null;
  /** Android Health Connect 등에 내보낸 대표 ExerciseSession 레코드 ID입니다. */
  healthConnectRecordId: string | null;
  /** 외부 헬스 플랫폼과 마지막으로 동기화된 ISO-8601 시각입니다. */
  healthSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
