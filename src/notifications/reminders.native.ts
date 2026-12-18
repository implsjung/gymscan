/**
 * Android 및 iOS의 기기 내 운동 예약 알림과 주간 목표 달성 알림을 관리한다.
 * 권한 및 Android 알림 채널을 처리하고 같은 주의 목표 달성 알림이 중복 발생하지 않도록 한다.
 */

import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { getPreferences } from '@/db/preferences';
import { readPreference, writePreference } from '@/db/preferences-store';
import { listWorkoutStatsInRange } from '@/db/workout-repository';
import { dayKey, summarize, weekStart } from '@/analytics/workout-stats';

const channel = 'workout';
/** 앱이 활성화된 상태에서도 예약 알림을 시스템 배너와 알림 목록에 표시하도록 설정한다. */
export function initializeNotifications(): void {
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
}

/**
 * 알림 활성화 시 사용자 권한, 시간 형식, Android 채널을 검증한 뒤 매일 알림을 예약한다.
 * 새 예약이 성공한 후 기존 예약을 취소하여 예약 변경 실패 시 이전 알림이 사라지는 일을 방지한다.
 */
export async function configureReminder(enabled: boolean, time: string, previousId: string | null): Promise<string | null> {
  if (!enabled) {
    if (previousId) await Notifications.cancelScheduledNotificationAsync(previousId);
    return null;
  }
  const [hour, minute] = time.split(':').map(Number);
  if (!/^\d{2}:\d{2}$/.test(time) || hour > 23 || minute > 59) throw new Error('알림 시간은 HH:MM 형식으로 입력해 주세요.');
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(channel, { name: '운동 알림', importance: AndroidImportance.DEFAULT });
  const permissions = await Notifications.requestPermissionsAsync();
  if (!permissions.granted) throw new Error('알림 권한을 허용해 주세요.');
  const id = await Notifications.scheduleNotificationAsync({ content: { title: 'GymScan 운동 시간', body: '오늘의 운동을 기록해 보세요.' }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: channel } });
  if (previousId) await Notifications.cancelScheduledNotificationAsync(previousId);
  return id;
}

/** 이번 주의 세 목표를 모두 달성한 경우에만 주간 식별자를 이용해 최초 한 번 알림을 보낸다. */
export async function notifyGoalAchievement(): Promise<void> {
  const preferences = await getPreferences();
  if (!preferences.reminderEnabled || !(await Notifications.getPermissionsAsync()).granted) return;
  const now = new Date();
  const start = weekStart(now);
  const key = `gymscan.goal-notified.${dayKey(start)}`;
  if (await readPreference(key)) return;
  const totals = summarize(await listWorkoutStatsInRange(start, now));
  if (totals.count < preferences.weeklyWorkouts || totals.minutes < preferences.weeklyMinutes || totals.calories < preferences.weeklyCalories) return;
  await Notifications.scheduleNotificationAsync({ content: { title: '이번 주 운동 목표 달성!', body: '설정한 운동 목표를 모두 달성했습니다.' }, trigger: { channelId: channel } });
  await writePreference(key, 'true');
}
