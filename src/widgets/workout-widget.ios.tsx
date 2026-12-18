/**
 * iOS 홈 화면 위젯의 SwiftUI 레이아웃 및 스냅샷 갱신 진입점이다.
 * 공유된 운동 요약 데이터와 앱 촬영 화면으로 이동하는 딥링크를 렌더링한다.
 */

import { Link, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';
import { PlatformColor } from 'react-native';

type Props = { count: number; minutes: number; goal: number; period: string };
const WorkoutWidget = (props: Props) => {
  'widget';
  return <VStack modifiers={[containerBackground(PlatformColor('systemBackground'), 'widget')]}><Text modifiers={[font({ size: 16, weight: 'bold' })]}>GymScan · {props.period}</Text><Text>{props.count}/{props.goal}회 · {props.minutes}분</Text><Link label="계기판 촬영 →" destination="gymscan:///?scan=1" /></VStack>;
};
const widget = createWidget('WorkoutWidget', WorkoutWidget, { count: 0, minutes: 0, goal: 3, period: '이번 주' });
/** 앱에서 계산한 최신 운동 수치를 iOS 위젯 스냅샷으로 갱신한다. */
export function updateWorkoutWidget(count: number, minutes: number, goal: number, period: string) {
  widget.updateSnapshot({ count, minutes, goal, period });
}
