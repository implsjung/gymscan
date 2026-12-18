/**
 * 시스템 색상 모드에 해당하는 공통 색상 팔레트를 선택한다.
 * 웹 공통 UI가 하나의 테마 선택 규칙을 사용하도록 한다.
 */

/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

/** 운영체제에서 읽은 색상 모드를 공통 테마 팔레트에 매핑한다. */
export function useTheme() {
  const scheme = useColorScheme();
  const theme = scheme === 'dark' ? 'dark' : 'light';

  return Colors[theme];
}
