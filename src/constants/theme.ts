/**
 * 내비게이션 색상, 웹 여백, 최대 콘텐츠 폭 등 화면 공통 UI 상수를 정의한다.
 * 플랫폼별 하단 탭 여백을 제공해 운동 기록이 탭에 가려지지 않도록 한다.
 */

import { Platform } from 'react-native';

/** 시스템 테마에 따라 내비게이션과 웹 공통 컴포넌트에서 사용하는 색상 팔레트다. */
export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
} as const;

/** 밝은 테마와 어두운 테마에서 공통으로 사용하는 색상 키다. */
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** 웹 탭의 패딩과 간격에 사용하는 공통 치수다. */
export const Spacing = { one: 4, two: 8, three: 16, five: 32 } as const;

/** 하단 네이티브 탭에 콘텐츠가 가려지지 않도록 플랫폼별 여유 공간을 확보한다. */
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
/** 태블릿과 웹에서 콘텐츠가 지나치게 넓어지지 않도록 최대 폭을 지정한다. */
export const MaxContentWidth = 800;
