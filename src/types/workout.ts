/**
 * GymScan 운동기구, 지표, OCR 블록, 기록 입력 및 저장 모델의 공통 타입이다.
 * OCR·UI·저장소·통계·Health Connect 사이에서 날짜, 단위 및 누락값의 계약을 공유한다.
 */

/**
 * 지원하는 헬스장 유산소 운동 기구 종류이다.
 */
export type EquipmentType =
  | 'treadmill'
  | 'stair_climber'
  | 'cycle'
  | 'elliptical'
  | 'rower'
  | 'other';

/**
 * 운동 기구 계기판에서 추출하는 지표 필드 키이다.
 */
export type MetricFieldKey = keyof WorkoutMetrics;

/**
 * 이미지 픽셀 좌표계 기준의 정규화된 2D 바운딩 박스이다.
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
 * 좌표 기반 운동 파서가 사용하는 정규화된 OCR 텍스트 블록이다.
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
export type FieldExtractionSource = 'unit' | 'label_proximity' | 'led_inferred' | 'learned';

/**
 * 계기판 이미지의 OCR 블록을 파싱한 운동 기록 초안이다.
 */
export interface ParsedWorkoutDraft {
  equipmentType: EquipmentType;
  metrics: WorkoutMetrics;
  /** 신뢰도가 낮거나 LED 추론/누락으로 사용자 확인이 필요한 필드 목록이다. */
  lowConfidenceFields: MetricFieldKey[];
  /** 디버깅 및 파서 개선을 위해 보관하는 전체 OCR 원문이다. */
  rawOcrText: string;
  /** UI 표시 및 디버깅을 위한 필드별 추출 출처이다. */
  fieldSources: Partial<Record<MetricFieldKey, FieldExtractionSource>>;
  /** 학습 제안이 적용되기 전의 OCR 값이다. 사용자가 제안을 수정하거나 거부한 경우 원래 값에 대한 규칙을 갱신한다. */
  originalMetrics?: WorkoutMetrics;
}

/**
 * SQLite에 운동 기록을 생성하거나 수정할 때 전달하는 입력 데이터이다.
 */
export interface WorkoutSessionInput {
  equipmentType: EquipmentType;
  metrics: WorkoutMetrics;
  /** ISO-8601 형식의 운동 일시(기본값은 촬영/현재 시각). */
  exercisedAt: string;
  /** 크롭된 계기판 이미지의 로컬 URI이다. */
  croppedImageUri: string | null;
  /** 추후 파서 튜닝을 위해 저장하는 OCR 원문이다. */
  rawOcrText: string;
  lowConfidenceFields: MetricFieldKey[];
  memo?: string | null;
}

/**
 * `workout_sessions` SQLite 테이블에 저장된 운동 기록 행이다.
 */
export interface WorkoutSessionRecord extends WorkoutSessionInput {
  id: number;
  memo: string | null;
  /** Android Health Connect 등에 내보낸 대표 ExerciseSession 레코드 ID이다. */
  healthConnectRecordId: string | null;
  /** 외부 헬스 플랫폼과 마지막으로 동기화된 ISO-8601 시각이다. */
  healthSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * 통계 화면에 필요한 최소 데이터다.
 * 이미지 URI, OCR 원문, 메모, 외부 연동 상태는 제외하여 전체 기록 조회의 전송 비용을 줄인다.
 */
export interface WorkoutStatsRecord {
  id: number;
  equipmentType: EquipmentType;
  exercisedAt: string;
  metrics: Pick<WorkoutMetrics, 'durationSeconds' | 'distanceKm' | 'caloriesKcal' | 'floors' | 'steps'>;
}
