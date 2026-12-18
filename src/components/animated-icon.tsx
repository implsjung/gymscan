/**
 * GymScan의 네이티브 시작 화면을 운동기구와 스캔 애니메이션으로 연결한다.
 * 단일 Reanimated 진행값으로 달리는 동작, 벨트, 계기판 스캔과 페이드를 제어하고 종료 시 오버레이를 제거한다.
 */

import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const BACKGROUND = '#071426';
const TEAL = '#37E6D1';
const WHITE = '#F1FAFC';
const MUTED_TEAL = '#427A86';
const DURATION = 1200;
const MARK_SIZE = 112;
const SCENE_WIDTH = 276;
const SCENE_HEIGHT = 184;
const BELT_SEGMENTS = Array.from({ length: 11 }, (_, index) => index);

type MotionProps = { progress: SharedValue<number> };
type LimbProps = MotionProps & { arm: boolean; front: boolean };

/**
 * 팔 또는 다리의 두 마디를 연결해 관절을 기준으로 회전시킨다.
 * 앞뒤 팔다리는 반대 위상으로 움직이며 다리의 무릎과 팔꿈치는 상체의 동작과 함께 굽혀진다.
 */
function RunnerLimb({ progress, arm, front }: LimbProps) {
  const length = arm ? 21 : 28;
  const lowerLength = arm ? 18 : 27;
  const thickness = arm ? 8 : 10;
  const color = front ? WHITE : MUTED_TEAL;
  const phaseOffset = front ? 0 : Math.PI;

  const upperMotion = useAnimatedStyle(() => {
    const signal = Math.sin(progress.get() * Math.PI * 5 + phaseOffset);
    const angle = arm ? 12 - signal * 37 : -5 + signal * 34;
    return { transform: [{ rotate: `${angle}deg` }] };
  });
  const lowerMotion = useAnimatedStyle(() => {
    const signal = Math.sin(progress.get() * Math.PI * 5 + phaseOffset + 0.9);
    const angle = arm ? -75 + signal * 12 : 15 + Math.max(0, signal) * 50;
    return { transform: [{ rotate: `${angle}deg` }] };
  });

  return (
    <Animated.View
      style={[
        styles.joint,
        { left: arm ? 27 : 19, top: arm ? 26 : 65, width: thickness, height: length },
        upperMotion,
      ]}>
      <View style={{ width: thickness, height: length + 3, borderRadius: thickness / 2, backgroundColor: color }} />
      <Animated.View style={[styles.joint, { top: length - 2, width: thickness, height: lowerLength }, lowerMotion]}>
        <View style={{ width: thickness, height: lowerLength + 2, borderRadius: thickness / 2, backgroundColor: color }} />
        {!arm && <View style={[styles.shoe, { backgroundColor: front ? TEAL : MUTED_TEAL }]} />}
      </Animated.View>
    </Animated.View>
  );
}

/** 팔다리와 상체를 동일한 진행값으로 움직여 런닝머신 위에서 반복적으로 달리는 실루엣을 표현한다. */
function Runner({ progress }: MotionProps) {
  const bodyMotion = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.abs(Math.sin(progress.get() * Math.PI * 5)) * 5 }],
  }));

  return (
    <Animated.View style={[styles.runner, bodyMotion]}>
      <RunnerLimb progress={progress} arm front={false} />
      <RunnerLimb progress={progress} arm={false} front={false} />
      <View style={styles.torso} />
      <View style={styles.head} />
      <View style={styles.hip} />
      <RunnerLimb progress={progress} arm={false} front />
      <RunnerLimb progress={progress} arm front />
    </Animated.View>
  );
}

/**
 * 런닝머신 벨트와 계기판을 그린다.
 * 벨트 줄무늬의 가로 이동과 계기판을 통과하는 스캔 라인은 연속 진행값으로 계산해 추가 타이머를 만들지 않는다.
 */
function TreadmillScene({ progress }: MotionProps) {
  const beltMotion = useAnimatedStyle(() => ({
    transform: [{ translateX: -((progress.get() * 9) % 1) * 21 }],
  }));
  const scanMotion = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.16, 0.27, 0.74, 0.84], [0, 1, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(progress.get(), [0.23, 0.78], [0, 35], Extrapolation.CLAMP) }],
  }));
  const consoleGlow = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.24, 0.72, 0.88], [0.2, 1, 0.55], Extrapolation.CLAMP),
  }));

  return (
    <View style={styles.scene}>
      <View style={styles.halo} />
      <View style={styles.floorShadow} />
      <View style={styles.consoleSupport} />
      <View style={styles.handle} />
      <View style={styles.console}>
        <View style={styles.consoleDisplay}>
          <Text style={styles.consoleDigits}>08:15</Text>
          <Animated.View style={[styles.consoleTicks, consoleGlow]}>
            {[0, 1, 2, 3, 4].map((tick) => <View key={tick} style={[styles.consoleTick, { height: 3 + tick * 2 }]} />)}
          </Animated.View>
          <Animated.View style={[styles.scanLine, scanMotion]} />
        </View>
      </View>
      <View style={styles.deck}>
        <View style={styles.beltClip}>
          <Animated.View style={[styles.beltMarks, beltMotion]}>
            {BELT_SEGMENTS.map((segment) => <View key={segment} style={styles.beltMark} />)}
          </Animated.View>
        </View>
      </View>
      <View style={[styles.deckFoot, styles.deckFootLeft]} />
      <View style={[styles.deckFoot, styles.deckFootRight]} />
      <Runner progress={progress} />
    </View>
  );
}

/**
 * OS 스플래시와 같은 심볼을 먼저 표시하고 약 1.2초 동안 운동 애니메이션을 실행한다.
 * 애니메이션 감소 설정에서는 동작을 생략하고, 정상 종료 신호가 전달되지 않아도 보조 타이머로 화면을 해제한다.
 * 화면이 해제되면 애니메이션과 타이머를 취소하여 백그라운드에 작업이 남지 않도록 한다.
 */
export function AnimatedSplashOverlay() {
  const [laidOut, setLaidOut] = useState(false);
  const [visible, setVisible] = useState(true);
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const { width, height } = useWindowDimensions();
  const sceneScale = Math.max(0.65, Math.min(1, (width - 24) / SCENE_WIDTH, (height - 48) / 320));
  const finish = useCallback(() => setVisible(false), []);

  useEffect(() => {
    if (!laidOut || !visible) return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (!active) return;
      if (reducedMotion) {
        finish();
        return;
      }
      progress.set(withTiming(1, { duration: DURATION, easing: Easing.linear }, (completed) => {
        'worklet';
        if (completed) scheduleOnRN(finish);
      }));
    };
    // JS 애니메이션 종료 콜백이나 네이티브 hide 응답이 지연되어도 홈 화면을 계속 가리지 않도록 한다.
    timeout = setTimeout(finish, DURATION + 450);
    void SplashScreen.hideAsync().then(start, start);
    return () => {
      active = false;
      if (timeout !== undefined) clearTimeout(timeout);
      cancelAnimation(progress);
    };
  }, [finish, laidOut, progress, reducedMotion, visible]);

  const overlayMotion = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 0.79, 1], [1, 1, 0], Extrapolation.CLAMP),
  }));
  const markMotion = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(progress.get(), [0, 0.28], [0, -127], Extrapolation.CLAMP) * sceneScale },
      { scale: interpolate(progress.get(), [0, 0.28], [1, 0.54], Extrapolation.CLAMP) },
    ],
  }));
  const sceneMotion = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.14, 0.38], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(progress.get(), [0.14, 0.38], [12, 0], Extrapolation.CLAMP) }],
  }));
  const brandMotion = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.25, 0.55], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(progress.get(), [0.25, 0.55], [12, 0], Extrapolation.CLAMP) }],
  }));

  if (!visible) return null;
  return (
    <Animated.View
      onLayout={() => setLaidOut(true)}
      accessibilityLabel="GymScan 시작 화면"
      accessibilityViewIsModal
      importantForAccessibility="yes"
      style={[styles.splashOverlay, overlayMotion]}>
      <Animated.View style={[styles.mark, markMotion]}>
        <Image source={require('@/assets/images/gymscan-splash-mark.png')} style={styles.markImage} contentFit="contain" />
      </Animated.View>
      <View style={{ width: SCENE_WIDTH, height: 320, transform: [{ scale: sceneScale }] }}>
        <Animated.View style={[styles.scenePosition, sceneMotion]}>
          <TreadmillScene progress={progress} />
        </Animated.View>
        <Animated.View style={[styles.brand, brandMotion]}>
          <Text style={styles.wordmark}>Gym<Text style={styles.wordmarkAccent}>Scan</Text></Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: BACKGROUND,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 20,
  },
  mark: { position: 'absolute', width: MARK_SIZE, height: MARK_SIZE, zIndex: 2 },
  markImage: { width: MARK_SIZE, height: MARK_SIZE },
  scenePosition: { position: 'absolute', left: 0, right: 0, top: 66 },
  scene: { width: SCENE_WIDTH, height: SCENE_HEIGHT },
  halo: { position: 'absolute', width: 170, height: 170, top: -3, left: 33, borderRadius: 85, backgroundColor: '#0B2034', borderWidth: 1, borderColor: '#17384A' },
  runner: { position: 'absolute', top: 17, left: 77, width: 80, height: 140 },
  joint: { position: 'absolute', transformOrigin: '50% 0%' },
  head: { position: 'absolute', left: 35, top: 0, width: 21, height: 21, borderRadius: 11, backgroundColor: WHITE },
  torso: { position: 'absolute', left: 21, top: 22, width: 14, height: 48, borderRadius: 7, backgroundColor: TEAL, transform: [{ rotate: '18deg' }] },
  hip: { position: 'absolute', left: 17, top: 63, width: 15, height: 12, borderRadius: 6, backgroundColor: WHITE },
  shoe: { position: 'absolute', left: -1, bottom: -5, width: 20, height: 8, borderRadius: 4 },
  consoleSupport: { position: 'absolute', left: 215, top: 87, width: 7, height: 66, borderRadius: 4, backgroundColor: '#345065', transform: [{ rotate: '-13deg' }] },
  handle: { position: 'absolute', left: 170, top: 94, width: 60, height: 6, borderRadius: 3, backgroundColor: '#345065', transform: [{ rotate: '-8deg' }] },
  console: { position: 'absolute', right: 15, top: 46, width: 70, height: 51, borderRadius: 10, backgroundColor: '#213B50', padding: 5, borderWidth: 1, borderColor: '#426478' },
  consoleDisplay: { flex: 1, backgroundColor: '#06111E', borderRadius: 6, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 5, borderWidth: 1, borderColor: '#244A55' },
  consoleDigits: { fontSize: 14, fontWeight: '700', color: TEAL, fontVariant: ['tabular-nums'], letterSpacing: 0.6 },
  consoleTicks: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 10 },
  consoleTick: { width: 5, borderRadius: 2, backgroundColor: TEAL },
  scanLine: { position: 'absolute', top: 0, left: 0, right: 0, height: 2, backgroundColor: '#A6FFF3' },
  floorShadow: { position: 'absolute', top: 167, left: 27, right: 12, height: 11, borderRadius: 6, backgroundColor: '#030B14' },
  deck: { position: 'absolute', top: 145, left: 31, right: 15, height: 17, backgroundColor: '#27475D', borderRadius: 8, padding: 3 },
  beltClip: { flex: 1, overflow: 'hidden', backgroundColor: '#122738', borderRadius: 5 },
  beltMarks: { flexDirection: 'row', alignItems: 'center', gap: 12, height: '100%', width: 260 },
  beltMark: { width: 9, height: 2, borderRadius: 1, backgroundColor: TEAL, opacity: 0.55 },
  deckFoot: { position: 'absolute', top: 157, width: 19, height: 10, borderRadius: 5, backgroundColor: '#466477' },
  deckFootLeft: { left: 44 },
  deckFootRight: { right: 25 },
  brand: { position: 'absolute', left: 0, right: 0, top: 260, alignItems: 'center' },
  wordmark: { color: WHITE, fontSize: 37, fontWeight: '800', letterSpacing: -1.5 },
  wordmarkAccent: { color: TEAL },
});
