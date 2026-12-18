/**
 * 운동 목표, 자동 동기화, OCR 학습 및 알림에 대한 영구 설정을 관리한다.
 * 이전 버전과 손상된 값에 대응할 수 있도록 기본값 보완과 타입 검증을 수행한다.
 */

import { readPreference, writePreference } from './preferences-store';

/** 운동 목표, 연동, 앱 알림 및 개인 OCR 학습에 필요한 사용자 설정이다. */
export interface WorkoutPreferences {
  weeklyWorkouts: number;
  weeklyMinutes: number;
  weeklyCalories: number;
  autoSync: boolean;
  reminderTime: string;
  reminderEnabled: boolean;
  reminderId: string | null;
  learnOcr: boolean;
}

const key = 'gymscan.preferences.v1';
export const defaultPreferences: WorkoutPreferences = {
  weeklyWorkouts: 3, weeklyMinutes: 150, weeklyCalories: 1000,
  autoSync: true, reminderTime: '19:00', reminderEnabled: false,
  reminderId: null, learnOcr: true,
};

/**
 * 저장된 설정을 기본값과 병합해 이전 버전의 누락된 필드를 보완한다.
 * 손상된 데이터로 인해 앱 초기화가 중단되는 것을 막고 목표값이 0 이하가 되지 않도록 검증한다.
 */
export async function getPreferences(): Promise<WorkoutPreferences> {
  const raw = await readPreference(key);
  const values = { ...defaultPreferences };
  if (!raw) return values;
  try {
    const parsed: Partial<WorkoutPreferences> = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return values;
    for (const field of ['weeklyWorkouts', 'weeklyMinutes', 'weeklyCalories'] as const) {
      const value = parsed[field];
      if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) values[field] = value;
    }
    for (const field of ['autoSync', 'reminderEnabled', 'learnOcr'] as const) {
      if (typeof parsed[field] === 'boolean') values[field] = parsed[field];
    }
    if (typeof parsed.reminderTime === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(parsed.reminderTime)) values.reminderTime = parsed.reminderTime;
    if (typeof parsed.reminderId === 'string') values.reminderId = parsed.reminderId;
  } catch { /* 읽을 수 없는 설정은 기본값을 사용한다. */ }
  return values;
}

/** 검증된 설정을 하나의 JSON 값으로 저장하여 다중 필드의 변경을 함께 반영한다. */
export async function savePreferences(value: WorkoutPreferences): Promise<void> {
  await writePreference(key, JSON.stringify(value));
}
