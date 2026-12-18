/**
 * 이번 주 운동량과 목표를 계산하여 운영체제의 위젯 스냅샷을 갱신한다.
 * 운동 저장·삭제, 앱 진입, 설정 변경 및 백업 복원으로 운동량이 바뀔 때 호출한다.
 */

import { summarize, weekStart } from '@/analytics/workout-stats';
import { Platform } from 'react-native';
import { getPreferences } from '@/db/preferences';
import { listWorkoutStatsInRange } from '@/db/workout-repository';
import { updateWorkoutWidget } from './workout-widget';

/** 월요일부터 현재까지 운동량과 저장된 목표를 병렬 조회해 위젯을 갱신한다. */
export async function refreshWorkoutWidget(): Promise<void> {
  // 웹에는 홈 화면 위젯이 없으므로 데이터 조회와 설정 초기화도 생략한다.
  if (Platform.OS === 'web') return;
  const now = new Date();
  const start = weekStart(now);
  const [records, preferences] = await Promise.all([listWorkoutStatsInRange(start, now), getPreferences()]);
  const totals = summarize(records);
  updateWorkoutWidget(totals.count, Math.round(totals.minutes), preferences.weeklyWorkouts, `${start.getMonth() + 1}/${start.getDate()} 주간`);
}
