import type { WorkoutSessionInput, WorkoutSessionRecord } from '../types/workout';

const memoryStore: WorkoutSessionRecord[] = [];
let nextId = 1;

/**
 * 웹/테스트 환경의 메모리 저장소에 새 운동 기록을 추가합니다.
 */
export async function createWorkoutSession(
  input: WorkoutSessionInput
): Promise<WorkoutSessionRecord> {
  const now = new Date().toISOString();
  const record: WorkoutSessionRecord = {
    ...input,
    id: nextId++,
    memo: input.memo ?? null,
    healthConnectRecordId: null,
    healthSyncedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  memoryStore.unshift(record);
  return record;
}

/**
 * 메모리 저장소에서 운동 일시 내림차순으로 기록 목록을 조회합니다.
 */
export async function listWorkoutSessions(
  limit = 100,
  offset = 0
): Promise<WorkoutSessionRecord[]> {
  return [...memoryStore]
    .sort((a, b) => b.exercisedAt.localeCompare(a.exercisedAt))
    .slice(offset, offset + limit);
}

/**
 * 메모리 저장소에서 ID로 단건 운동 기록을 조회합니다.
 */
export async function getWorkoutSessionById(
  id: number
): Promise<WorkoutSessionRecord | null> {
  return memoryStore.find((item) => item.id === id) ?? null;
}

/**
 * 메모리 저장소에 보관된 기존 운동 기록을 수정합니다.
 */
export async function updateWorkoutSession(
  id: number,
  input: WorkoutSessionInput
): Promise<WorkoutSessionRecord | null> {
  const index = memoryStore.findIndex((item) => item.id === id);
  if (index === -1) return null;

  const updated: WorkoutSessionRecord = {
    ...memoryStore[index],
    ...input,
    memo: input.memo ?? null,
    updatedAt: new Date().toISOString(),
  };
  memoryStore[index] = updated;
  return updated;
}

/**
 * 메모리 저장소에서 ID에 해당하는 운동 기록을 삭제합니다.
 */
export async function deleteWorkoutSession(id: number): Promise<void> {
  const index = memoryStore.findIndex((item) => item.id === id);
  if (index !== -1) {
    memoryStore.splice(index, 1);
  }
}

/**
 * 웹/테스트 메모리 저장소에서 Health Connect 동기화 상태를 갱신합니다.
 */
export async function markWorkoutSessionHealthSynced(
  id: number,
  healthConnectRecordId: string,
  syncedAt = new Date().toISOString()
): Promise<WorkoutSessionRecord | null> {
  const record = memoryStore.find((item) => item.id === id);
  if (!record) {
    return null;
  }
  record.healthConnectRecordId = healthConnectRecordId;
  record.healthSyncedAt = syncedAt;
  record.updatedAt = syncedAt;
  return record;
}
