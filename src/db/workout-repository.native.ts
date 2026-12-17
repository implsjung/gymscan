import * as SQLite from 'expo-sqlite';
import {
  deleteWorkoutImage,
  persistWorkoutImage,
} from './workout-image-storage.native';
import type {
  EquipmentType,
  MetricFieldKey,
  WorkoutSessionInput,
  WorkoutSessionRecord,
} from '../types/workout';

const DB_NAME = 'gymscan_workouts.db';

async function cleanupWorkoutImage(uri: string | null): Promise<void> {
  try {
    await deleteWorkoutImage(uri);
  } catch {
    // 파일 정리 실패가 기록 저장소 작업 결과를 바꾸지 않게 합니다.
  }
}

interface WorkoutSessionRow {
  id: number;
  equipment_type: string;
  duration_seconds: number | null;
  distance_km: number | null;
  calories_kcal: number | null;
  speed_kmh: number | null;
  incline_percent: number | null;
  floors: number | null;
  steps: number | null;
  spm: number | null;
  rpm: number | null;
  level: number | null;
  watts: number | null;
  heart_rate_bpm: number | null;
  exercised_at: string;
  cropped_image_uri: string | null;
  raw_ocr_text: string;
  low_confidence_fields: string;
  memo: string | null;
  health_connect_record_id: string | null;
  health_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * 기존 SQLite DB에 Health Connect 동기화 상태 컬럼이 없으면 추가합니다.
 */
async function ensureHealthSyncColumns(
  db: SQLite.SQLiteDatabase
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(workout_sessions)`
  );
  const columnNames = new Set(columns.map((column) => column.name));

  if (!columnNames.has('health_connect_record_id')) {
    await db.execAsync(
      `ALTER TABLE workout_sessions ADD COLUMN health_connect_record_id TEXT;`
    );
  }
  if (!columnNames.has('health_synced_at')) {
    await db.execAsync(
      `ALTER TABLE workout_sessions ADD COLUMN health_synced_at TEXT;`
    );
  }
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * 로컬 SQLite 데이터베이스를 열고 `workout_sessions` 테이블 및 인덱스를 초기화합니다.
 */
export async function getWorkoutDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS workout_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          equipment_type TEXT NOT NULL,
          duration_seconds INTEGER,
          distance_km REAL,
          calories_kcal REAL,
          speed_kmh REAL,
          incline_percent REAL,
          floors INTEGER,
          steps INTEGER,
          spm INTEGER,
          rpm INTEGER,
          level INTEGER,
          watts INTEGER,
          heart_rate_bpm INTEGER,
          exercised_at TEXT NOT NULL,
          cropped_image_uri TEXT,
          raw_ocr_text TEXT NOT NULL DEFAULT '',
          low_confidence_fields TEXT NOT NULL DEFAULT '[]',
          memo TEXT,
          health_connect_record_id TEXT,
          health_synced_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_workout_sessions_exercised_at
          ON workout_sessions (exercised_at DESC);
      `);
      await ensureHealthSyncColumns(db);
      return db;
    })();
  }
  return dbPromise;
}

/**
 * JSON 문자열로 저장된 확인 필요 필드 목록을 파싱합니다.
 */
function parseLowConfidenceFields(raw: string): MetricFieldKey[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MetricFieldKey[]) : [];
  } catch {
    return [];
  }
}

/**
 * SQLite 테이블 행(`WorkoutSessionRow`)을 앱 모델(`WorkoutSessionRecord`)로 변환합니다.
 */
function mapRowToRecord(row: WorkoutSessionRow): WorkoutSessionRecord {
  return {
    id: row.id,
    equipmentType: row.equipment_type as EquipmentType,
    metrics: {
      durationSeconds: row.duration_seconds,
      distanceKm: row.distance_km,
      caloriesKcal: row.calories_kcal,
      speedKmh: row.speed_kmh,
      inclinePercent: row.incline_percent,
      floors: row.floors,
      steps: row.steps,
      spm: row.spm,
      rpm: row.rpm,
      level: row.level,
      watts: row.watts,
      heartRateBpm: row.heart_rate_bpm,
    },
    exercisedAt: row.exercised_at,
    croppedImageUri: row.cropped_image_uri,
    rawOcrText: row.raw_ocr_text,
    lowConfidenceFields: parseLowConfidenceFields(row.low_confidence_fields),
    memo: row.memo,
    healthConnectRecordId: row.health_connect_record_id ?? null,
    healthSyncedAt: row.health_synced_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** 이전 버전에서 캐시에 저장된 이미지가 있으면 앱 문서 디렉터리로 옮깁니다. */
async function migrateWorkoutImage(
  db: SQLite.SQLiteDatabase,
  row: WorkoutSessionRow
): Promise<WorkoutSessionRow> {
  if (!row.cropped_image_uri) return row;

  try {
    const persistentUri = await persistWorkoutImage(row.cropped_image_uri);
    if (persistentUri === row.cropped_image_uri) return row;

    await db.runAsync(
      `UPDATE workout_sessions SET cropped_image_uri = ? WHERE id = ? AND cropped_image_uri = ?`,
      persistentUri,
      row.id,
      row.cropped_image_uri
    );
    return { ...row, cropped_image_uri: persistentUri };
  } catch {
    // 이미지 이전에 실패해도 운동 기록 조회는 계속 가능하게 둡니다.
    return row;
  }
}

/**
 * 새 운동 기록을 SQLite에 저장하고 생성된 레코드를 반환합니다.
 */
export async function createWorkoutSession(
  input: WorkoutSessionInput
): Promise<WorkoutSessionRecord> {
  const db = await getWorkoutDatabase();
  const now = new Date().toISOString();
  const persistentImageUri = await persistWorkoutImage(input.croppedImageUri);

  let result: SQLite.SQLiteRunResult;
  try {
    result = await db.runAsync(
      `INSERT INTO workout_sessions (
      equipment_type,
      duration_seconds,
      distance_km,
      calories_kcal,
      speed_kmh,
      incline_percent,
      floors,
      steps,
      spm,
      rpm,
      level,
      watts,
      heart_rate_bpm,
      exercised_at,
      cropped_image_uri,
      raw_ocr_text,
      low_confidence_fields,
      memo,
      created_at,
      updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.equipmentType,
      input.metrics.durationSeconds,
      input.metrics.distanceKm,
      input.metrics.caloriesKcal,
      input.metrics.speedKmh,
      input.metrics.inclinePercent,
      input.metrics.floors,
      input.metrics.steps,
      input.metrics.spm,
      input.metrics.rpm,
      input.metrics.level,
      input.metrics.watts,
      input.metrics.heartRateBpm,
      input.exercisedAt,
      persistentImageUri,
      input.rawOcrText,
      JSON.stringify(input.lowConfidenceFields),
      input.memo ?? null,
      now,
      now
    );
  } catch (error) {
    if (persistentImageUri !== input.croppedImageUri) {
      await cleanupWorkoutImage(persistentImageUri);
    }
    throw error;
  }

  const created = await getWorkoutSessionById(result.lastInsertRowId);
  if (!created) {
    throw new Error('새로 저장한 운동 기록을 불러오지 못했습니다.');
  }
  return created;
}

/**
 * 저장된 운동 기록을 `exercised_at` 내림차순으로 조회합니다.
 */
export async function listWorkoutSessions(
  limit = 100,
  offset = 0
): Promise<WorkoutSessionRecord[]> {
  const db = await getWorkoutDatabase();
  const rows = await db.getAllAsync<WorkoutSessionRow>(
    `SELECT * FROM workout_sessions ORDER BY exercised_at DESC, id DESC LIMIT ? OFFSET ?`,
    limit,
    offset
  );
  const migratedRows = await Promise.all(
    rows.map((row) => migrateWorkoutImage(db, row))
  );
  return migratedRows.map(mapRowToRecord);
}

/** 저장된 전체 운동 기록 개수를 반환합니다. */
export async function countWorkoutSessions(): Promise<number> {
  const db = await getWorkoutDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) AS total FROM workout_sessions`
  );
  return row?.total ?? 0;
}

/**
 * 기본 키 ID로 단건 운동 기록을 조회합니다.
 */
export async function getWorkoutSessionById(
  id: number
): Promise<WorkoutSessionRecord | null> {
  const db = await getWorkoutDatabase();
  const row = await db.getFirstAsync<WorkoutSessionRow>(
    `SELECT * FROM workout_sessions WHERE id = ?`,
    id
  );
  if (!row) return null;
  return mapRowToRecord(await migrateWorkoutImage(db, row));
}

/**
 * 사용자가 수정한 내용으로 기존 운동 기록을 갱신합니다.
 */
export async function updateWorkoutSession(
  id: number,
  input: WorkoutSessionInput
): Promise<WorkoutSessionRecord | null> {
  const db = await getWorkoutDatabase();
  const existing = await getWorkoutSessionById(id);
  if (!existing) return null;

  const persistentImageUri = await persistWorkoutImage(input.croppedImageUri);
  const now = new Date().toISOString();

  try {
    await db.runAsync(
      `UPDATE workout_sessions SET
      equipment_type = ?,
      duration_seconds = ?,
      distance_km = ?,
      calories_kcal = ?,
      speed_kmh = ?,
      incline_percent = ?,
      floors = ?,
      steps = ?,
      spm = ?,
      rpm = ?,
      level = ?,
      watts = ?,
      heart_rate_bpm = ?,
      exercised_at = ?,
      cropped_image_uri = ?,
      raw_ocr_text = ?,
      low_confidence_fields = ?,
      memo = ?,
      updated_at = ?
      WHERE id = ?`,
      input.equipmentType,
      input.metrics.durationSeconds,
      input.metrics.distanceKm,
      input.metrics.caloriesKcal,
      input.metrics.speedKmh,
      input.metrics.inclinePercent,
      input.metrics.floors,
      input.metrics.steps,
      input.metrics.spm,
      input.metrics.rpm,
      input.metrics.level,
      input.metrics.watts,
      input.metrics.heartRateBpm,
      input.exercisedAt,
      persistentImageUri,
      input.rawOcrText,
      JSON.stringify(input.lowConfidenceFields),
      input.memo ?? null,
      now,
      id
    );
  } catch (error) {
    if (persistentImageUri !== input.croppedImageUri) {
      await cleanupWorkoutImage(persistentImageUri);
    }
    throw error;
  }

  if (existing.croppedImageUri !== persistentImageUri) {
    await cleanupWorkoutImage(existing.croppedImageUri);
  }
  return getWorkoutSessionById(id);
}

/**
 * 기본 키 ID에 해당하는 운동 기록을 SQLite에서 삭제합니다.
 */
export async function deleteWorkoutSession(id: number): Promise<void> {
  const db = await getWorkoutDatabase();
  const existing = await getWorkoutSessionById(id);
  await db.runAsync(`DELETE FROM workout_sessions WHERE id = ?`, id);
  if (existing) await cleanupWorkoutImage(existing.croppedImageUri);
}

/**
 * 외부 헬스 플랫폼(Health Connect) 내보내기 완료 상태와 레코드 ID를 저장합니다.
 */
export async function markWorkoutSessionHealthSynced(
  id: number,
  healthConnectRecordId: string,
  syncedAt = new Date().toISOString()
): Promise<WorkoutSessionRecord | null> {
  const db = await getWorkoutDatabase();
  await db.runAsync(
    `UPDATE workout_sessions
     SET health_connect_record_id = ?, health_synced_at = ?, updated_at = ?
     WHERE id = ?`,
    healthConnectRecordId,
    syncedAt,
    syncedAt,
    id
  );
  return getWorkoutSessionById(id);
}
