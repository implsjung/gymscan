/**
 * 앱 루트 레이아웃과 테마, 네이티브 스플래시 및 알림 초기화를 연결한다.
 * Expo Router가 플랫폼별 탭을 렌더링하기 전에 공통 초기화 상태를 설정한다.
 */

import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { initializeNotifications } from '@/notifications/reminders';

// 네이티브 시작 화면을 앱 오버레이가 준비될 때까지 유지한다.
void SplashScreen.preventAutoHideAsync().catch(() => {});
initializeNotifications();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AppTabs />
      <AnimatedSplashOverlay />
    </ThemeProvider>
  );
}
