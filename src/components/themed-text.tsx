/**
 * 웹 내비게이션용 공통 텍스트 컴포넌트다.
 * 사용자의 시스템 테마와 선택 상태에 따른 색상 및 글꼴 굵기를 하나의 텍스트 스타일로 합성한다.
 */

import { StyleSheet, Text, type TextProps } from 'react-native';
import type { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ThemedTextProps = TextProps & { type?: 'small' | 'smallBold'; themeColor?: ThemeColor };

/** 웹 탭의 텍스트에 현재 테마의 전경색과 일반·강조 글꼴 스타일을 적용한다. */
export function ThemedText({ style, type = 'small', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  return <Text style={[{ color: theme[themeColor ?? 'text'] }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  small: { fontSize: 14, lineHeight: 20, fontWeight: 500 },
  smallBold: { fontSize: 14, lineHeight: 20, fontWeight: 700 },
});
