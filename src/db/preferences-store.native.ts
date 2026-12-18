/**
 * 네이티브 설정의 키-값 저장소 어댑터다.
 * Expo SQLite의 KV 저장 기능을 사용하여 화면 재진입 및 앱 재시작 후에도 값을 유지한다.
 */

import Storage from 'expo-sqlite/kv-store';

/** 네이티브 KV 저장소에서 지정한 키의 값을 조회한다. 저장된 값이 없으면 null을 반환한다. */
export async function readPreference(key: string): Promise<string | null> {
  return Storage.getItem(key);
}

/** 설정 또는 대기열의 직렬화된 문자열을 저장한다. 호출자는 쓰기 완료를 기다릴 수 있다. */
export async function writePreference(key: string, value: string): Promise<void> {
  await Storage.setItem(key, value);
}
