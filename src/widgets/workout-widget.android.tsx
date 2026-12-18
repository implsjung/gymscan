/**
 * Android 홈 화면 위젯의 Jetpack Compose 레이아웃과 스냅샷 갱신 진입점이다.
 * 격리된 위젯 런타임에서 주간 운동 정보와 계기판 촬영 링크를 props만으로 렌더링한다.
 */

import { Column, Text } from '@expo/ui/jetpack-compose';
import { openURL } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

type Props = { count: number; minutes: number; goal: number; period: string };
const WorkoutWidget = (props: Props) => {
  'widget';
  return <Column><Text style={{ fontSize: 16, fontWeight: 'bold' }}>GymScan · {props.period}</Text><Text>{props.count}/{props.goal}회 · {props.minutes}분</Text><Text modifiers={[openURL('gymscan:///?scan=1')]}>계기판 촬영 →</Text></Column>;
};
const widget = createWidget('WorkoutWidget', WorkoutWidget, { count: 0, minutes: 0, goal: 3, period: '이번 주' });
/** 앱에서 계산한 최신 운동 수치를 Android 위젯에 전달한다. 위젯 내부에서는 DB 조회를 수행하지 않는다. */
export function updateWorkoutWidget(count: number, minutes: number, goal: number, period: string) {
  widget.updateSnapshot({ count, minutes, goal, period });
}
