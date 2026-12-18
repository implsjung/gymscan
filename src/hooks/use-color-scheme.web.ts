/**
 * 웹에서 시스템 색상 모드 변경을 구독한다.
 * 서버 렌더링 단계에서는 밝은 테마를 사용하고 브라우저 활성화 이후 실제 색상 모드를 반영한다.
 */

import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

/** 시스템 색상 모드 변경을 구독하고 컴포넌트가 해제될 때 리스너를 제거한다. */
function subscribe(onStoreChange: () => void) {
  const subscription = Appearance.addChangeListener(onStoreChange);
  return () => subscription.remove();
}

export function useColorScheme() {
  // 서버 렌더링과 첫 브라우저 렌더링의 테마를 일치시켜 hydration 불일치를 피한다.
  return useSyncExternalStore(subscribe, Appearance.getColorScheme, () => 'light');
}
