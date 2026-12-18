/**
 * 웹과 서버 렌더링 환경의 키-값 저장소 어댑터다.
 * 브라우저에서는 localStorage를 사용하고 해당 API가 없는 환경에서는 메모리 값을 반환한다.
 */

const memory = new Map<string, string>();

/** 플랫폼에서 사용 가능한 저장소의 값을 읽는다. */
export async function readPreference(key: string): Promise<string | null> {
  return typeof localStorage === 'undefined' ? memory.get(key) ?? null : localStorage.getItem(key);
}

/** 웹 저장소가 있으면 영구 저장하고 없으면 현재 렌더링 환경의 메모리에 저장한다. */
export async function writePreference(key: string, value: string): Promise<void> {
  if (typeof localStorage === 'undefined') memory.set(key, value);
  else localStorage.setItem(key, value);
}
