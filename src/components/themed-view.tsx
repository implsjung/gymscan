/**
 * 웹 내비게이션의 배경색을 처리하는 공통 View 래퍼다.
 * 테마 팔레트의 배경색과 호출자가 전달한 레이아웃 스타일을 병합한다.
 */

import { View, type ViewProps } from 'react-native';

import type { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ThemedViewProps = ViewProps & {
  type?: ThemeColor;
};

/** 웹 탭 배경색을 시스템 테마에 맞추고 전달된 레이아웃 스타일을 병합한다. */
export function ThemedView({ style, type, ...otherProps }: ThemedViewProps) {
  const theme = useTheme();

  return <View style={[{ backgroundColor: theme[type ?? 'background'] }, style]} {...otherProps} />;
}
