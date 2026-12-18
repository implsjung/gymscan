/**
 * 카메라 없이 검토 흐름을 체험할 수 있는 두 운동기구의 샘플 OCR 블록을 정의한다.
 * 실제 파서와 정규화 함수를 호출하여 샘플도 일반 OCR 결과와 같은 형태로 생성한다.
 */

import { adaptMlKitResultToOcrBlocks } from './mlkit-adapter';
import { parseWorkoutOcrBlocks } from './workout-parser';

/** 런닝머신 LED 계기판 파서 예시에 사용하는 운동 초안이다. */
export function buildSampleTreadmillDraft() {
  const blocks = adaptMlKitResultToOcrBlocks([
    { text: 'TIME', frame: { left: 40, top: 20, width: 80, height: 24 }, confidence: 0.96 },
    { text: '35', frame: { left: 36, top: 52, width: 42, height: 42 }, confidence: 0.72 },
    { text: ':', frame: { left: 82, top: 52, width: 10, height: 42 }, confidence: 0.65 },
    { text: '2O', frame: { left: 96, top: 52, width: 44, height: 42 }, confidence: 0.48 },
    { text: 'DIST', frame: { left: 200, top: 20, width: 80, height: 24 }, confidence: 0.95 },
    { text: '5.42', frame: { left: 196, top: 52, width: 95, height: 42 }, confidence: 0.92 },
    { text: 'CAL', frame: { left: 360, top: 20, width: 70, height: 24 }, confidence: 0.94 },
    { text: '410', frame: { left: 356, top: 52, width: 80, height: 42 }, confidence: 0.95 },
    { text: 'SPEED', frame: { left: 40, top: 140, width: 90, height: 24 }, confidence: 0.95 },
    { text: '9.2 km/h', frame: { left: 36, top: 172, width: 130, height: 40 }, confidence: 0.91 },
    { text: 'INCLINE', frame: { left: 220, top: 140, width: 100, height: 24 }, confidence: 0.94 },
    { text: '3.0', frame: { left: 228, top: 172, width: 70, height: 40 }, confidence: 0.89 },
  ]);
  return parseWorkoutOcrBlocks(blocks);
}

/** 스텝밀 LED 계기판 파서 예시에 사용하는 운동 초안이다. */
export function buildSampleStairClimberDraft() {
  const blocks = adaptMlKitResultToOcrBlocks([
    { text: 'STEPMILL', frame: { left: 20, top: 10, width: 160, height: 26 }, confidence: 0.95 },
    { text: 'TIME', frame: { left: 20, top: 50, width: 70, height: 22 }, confidence: 0.95 },
    { text: '2S:lO', frame: { left: 20, top: 80, width: 100, height: 38 }, confidence: 0.61 },
    { text: 'FLOORS', frame: { left: 160, top: 50, width: 90, height: 22 }, confidence: 0.94 },
    { text: '68', frame: { left: 170, top: 80, width: 60, height: 38 }, confidence: 0.93 },
    { text: 'CAL', frame: { left: 290, top: 50, width: 60, height: 22 }, confidence: 0.95 },
    { text: '315', frame: { left: 285, top: 80, width: 70, height: 38 }, confidence: 0.94 },
    { text: 'SPM', frame: { left: 20, top: 140, width: 65, height: 22 }, confidence: 0.93 },
    { text: '72', frame: { left: 25, top: 170, width: 55, height: 36 }, confidence: 0.9 },
    { text: 'LEVEL', frame: { left: 160, top: 140, width: 80, height: 22 }, confidence: 0.92 },
    { text: '10', frame: { left: 175, top: 170, width: 50, height: 36 }, confidence: 0.91 },
  ]);
  return parseWorkoutOcrBlocks(blocks);
}
