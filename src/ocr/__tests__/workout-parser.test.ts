/**
 * OCR 원시 구조 정규화, LED 숫자 보정, 기구별 지표 파싱과 ROI 계산을 검증한다.
 * 낮은 신뢰도 값과 분리된 문자 등 실제 계기판 오류 상황을 테스트한다.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  adaptMlKitResultToOcrBlocks,
  mergeOcrScriptBlocks,
} from '../mlkit-adapter.ts';
import { computeImageCropRect, DEFAULT_DASHBOARD_ROI } from '../roi-math.ts';
import {
  mergeAdjacentLedTokens,
  normalizeLedNumberToken,
  parseDurationToSeconds,
  parseWorkoutOcrBlocks,
} from '../workout-parser.ts';

describe('mlkit-adapter', () => {
  it('normalizes frame, rect, and cornerPoints into OcrBlock[]', () => {
    const blocks = adaptMlKitResultToOcrBlocks({
      blocks: [
        {
          text: 'TIME\n32:15',
          frame: { left: 10, top: 10, width: 120, height: 80 },
          lines: [
            {
              text: 'TIME',
              frame: { left: 10, top: 10, width: 80, height: 24 },
              confidence: 0.98,
            },
            {
              text: '32:15',
              frame: { left: 10, top: 44, width: 110, height: 40 },
              confidence: 0.94,
            },
          ],
        },
        {
          text: '4.52 KM',
          cornerPoints: [
            { x: 200, y: 40 },
            { x: 320, y: 40 },
            { x: 320, y: 80 },
            { x: 200, y: 80 },
          ],
          confidence: 0.91,
        },
      ],
    });

    assert.equal(blocks.length, 3);
    assert.equal(blocks[0].text, 'TIME');
    assert.equal(blocks[1].box.centerX, 65);
    assert.equal(blocks[2].box.width, 120);
    assert.equal(blocks[2].box.height, 40);
  });

  it('merges overlapping script results and keeps Korean labels', () => {
    const latin = adaptMlKitResultToOcrBlocks([
      {
        text: 'TIME',
        frame: { left: 10, top: 10, width: 60, height: 20 },
      },
      {
        text: '35:20',
        frame: { left: 10, top: 40, width: 80, height: 30 },
      },
    ]);
    const korean = adaptMlKitResultToOcrBlocks([
      {
        text: '시간',
        frame: { left: 10, top: 10, width: 60, height: 20 },
      },
      {
        text: '35:20',
        frame: { left: 10, top: 40, width: 80, height: 30 },
      },
    ]);

    const merged = mergeOcrScriptBlocks(latin, korean);

    assert.equal(merged.length, 2);
    assert.equal(merged[0].text, '시간');
    assert.equal(merged[1].text, '35:20');
  });

  it('assigns unique IDs to non-overlapping results from separate recognition models', () => {
    const latin = adaptMlKitResultToOcrBlocks([{ text: '30:00', frame: { left: 0, top: 0, width: 60, height: 20 } }]);
    const korean = adaptMlKitResultToOcrBlocks([{ text: '거리', frame: { left: 100, top: 0, width: 80, height: 20 } }]);
    const merged = mergeOcrScriptBlocks(latin, korean);
    assert.equal(merged.length, 2);
    assert.equal(new Set(merged.map((block) => block.id)).size, 2);
  });
});

describe('workout-parser (LED & dashboard recognition)', () => {
  it('fixes 7-segment LED misreads in numbers and durations', () => {
    assert.equal(normalizeLedNumberToken('O8;lS'), '08:15');
    assert.equal(normalizeLedNumberToken('B.G'), '8.6');
    assert.equal(parseDurationToSeconds('l:O5:3O'), 3930);
    assert.equal(parseDurationToSeconds('4S;l2'), 2712);
  });

  it('merges horizontally split 7-segment LED tokens on the same row', () => {
    const blocks = adaptMlKitResultToOcrBlocks([
      { text: '35', frame: { left: 30, top: 50, width: 40, height: 40 } },
      { text: ':', frame: { left: 74, top: 50, width: 10, height: 40 } },
      { text: '2O', frame: { left: 88, top: 50, width: 40, height: 40 } },
      { text: '5', frame: { left: 220, top: 50, width: 22, height: 40 } },
      { text: '.', frame: { left: 245, top: 50, width: 8, height: 40 } },
      { text: '42', frame: { left: 256, top: 50, width: 40, height: 40 } },
    ]);

    const merged = mergeAdjacentLedTokens(blocks);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].text, '35:2O');
    assert.equal(merged[1].text, '5.42');
  });

  it('recovers missing LED colons and decimal points and flags them for review', () => {
    const blocks = adaptMlKitResultToOcrBlocks([
      { text: 'TIME', frame: { left: 30, top: 20, width: 70, height: 22 } },
      { text: '3520', frame: { left: 26, top: 50, width: 90, height: 40 } },
      { text: 'DIST', frame: { left: 180, top: 20, width: 70, height: 22 } },
      { text: '542', frame: { left: 176, top: 50, width: 80, height: 40 } },
      { text: 'SPEED', frame: { left: 320, top: 20, width: 80, height: 22 } },
      { text: '85', frame: { left: 325, top: 50, width: 65, height: 40 } },
    ]);

    const parsed = parseWorkoutOcrBlocks(blocks);
    assert.equal(parsed.metrics.durationSeconds, 2120);
    assert.equal(parsed.metrics.distanceKm, 5.42);
    assert.equal(parsed.metrics.speedKmh, 8.5);
    assert.equal(parsed.fieldSources.durationSeconds, 'led_inferred');
    assert.equal(parsed.fieldSources.distanceKm, 'led_inferred');
    assert.equal(parsed.fieldSources.speedKmh, 'led_inferred');
    assert.ok(parsed.lowConfidenceFields.includes('durationSeconds'));
    assert.ok(parsed.lowConfidenceFields.includes('distanceKm'));
  });

  it('parses a StairMaster / 천국의 계단 LED dashboard', () => {
    const blocks = adaptMlKitResultToOcrBlocks([
      { text: '천국의 계단', frame: { left: 20, top: 10, width: 120, height: 24 } },
      { text: '시간', frame: { left: 20, top: 48, width: 60, height: 22 } },
      { text: '2S:lO', frame: { left: 20, top: 76, width: 95, height: 38 } },
      { text: 'FLOORS', frame: { left: 160, top: 48, width: 85, height: 22 } },
      { text: '68', frame: { left: 170, top: 76, width: 55, height: 38 } },
      { text: 'STEPS', frame: { left: 280, top: 48, width: 80, height: 22 } },
      { text: '1088', frame: { left: 275, top: 76, width: 85, height: 38 } },
      { text: 'SPM', frame: { left: 20, top: 135, width: 60, height: 22 } },
      { text: '72', frame: { left: 25, top: 165, width: 50, height: 36 } },
      { text: '칼로리', frame: { left: 160, top: 135, width: 75, height: 22 } },
      { text: '315', frame: { left: 165, top: 165, width: 70, height: 36 } },
    ]);

    const parsed = parseWorkoutOcrBlocks(blocks);
    assert.equal(parsed.equipmentType, 'stair_climber');
    assert.equal(parsed.metrics.durationSeconds, 1510);
    assert.equal(parsed.metrics.floors, 68);
    assert.equal(parsed.metrics.steps, 1088);
    assert.equal(parsed.metrics.spm, 72);
    assert.equal(parsed.metrics.caloriesKcal, 315);
  });

  it('parses a cycle dashboard with RPM, WATTS, and LEVEL', () => {
    const blocks = adaptMlKitResultToOcrBlocks([
      { text: 'TIME 45:00', frame: { left: 20, top: 20, width: 180, height: 32 } },
      { text: 'RPM', frame: { left: 20, top: 80, width: 70, height: 28 } },
      { text: '84', frame: { left: 120, top: 80, width: 60, height: 30 } },
      { text: 'LEVEL', frame: { left: 20, top: 140, width: 90, height: 28 } },
      { text: '12', frame: { left: 130, top: 140, width: 50, height: 30 } },
      { text: '165 W', frame: { left: 220, top: 80, width: 95, height: 32 } },
      { text: '320 kcal', frame: { left: 220, top: 20, width: 130, height: 36 } },
    ]);

    const parsed = parseWorkoutOcrBlocks(blocks);
    assert.equal(parsed.equipmentType, 'cycle');
    assert.equal(parsed.metrics.durationSeconds, 2700);
    assert.equal(parsed.metrics.rpm, 84);
    assert.equal(parsed.metrics.level, 12);
    assert.equal(parsed.metrics.watts, 165);
    assert.equal(parsed.metrics.caloriesKcal, 320);
  });

  it('parses a treadmill dashboard using units and label-below proximity', () => {
    const blocks = adaptMlKitResultToOcrBlocks([
      { text: 'TIME', rect: { left: 40, top: 20, width: 80, height: 24 }, confidence: 0.96 },
      { text: '35:20', rect: { left: 36, top: 52, width: 100, height: 42 }, confidence: 0.93 },
      { text: 'DIST', rect: { left: 200, top: 20, width: 80, height: 24 }, confidence: 0.95 },
      { text: '5.42', rect: { left: 196, top: 52, width: 95, height: 42 }, confidence: 0.92 },
      { text: 'CAL', rect: { left: 360, top: 20, width: 70, height: 24 }, confidence: 0.94 },
      { text: '410', rect: { left: 356, top: 52, width: 80, height: 42 }, confidence: 0.95 },
      { text: 'SPEED', rect: { left: 40, top: 140, width: 90, height: 24 }, confidence: 0.95 },
      { text: '9.2 km/h', rect: { left: 36, top: 172, width: 130, height: 40 }, confidence: 0.9 },
      { text: 'INCLINE', rect: { left: 220, top: 140, width: 100, height: 24 }, confidence: 0.94 },
      { text: '3.0', rect: { left: 228, top: 172, width: 70, height: 40 }, confidence: 0.89 },
    ]);

    const parsed = parseWorkoutOcrBlocks(blocks);

    assert.equal(parsed.equipmentType, 'treadmill');
    assert.equal(parsed.metrics.durationSeconds, 2120);
    assert.equal(parsed.metrics.distanceKm, 5.42);
    assert.equal(parsed.metrics.caloriesKcal, 410);
    assert.equal(parsed.metrics.speedKmh, 9.2);
    assert.equal(parsed.metrics.inclinePercent, 3.0);
    assert.deepEqual(parsed.lowConfidenceFields, []);
  });

  it('flags low-confidence OCR values instead of hiding uncertainty', () => {
    const blocks = adaptMlKitResultToOcrBlocks([
      { text: 'TIME', frame: { left: 20, top: 20, width: 80, height: 24 }, confidence: 0.95 },
      { text: '2O:1S', frame: { left: 20, top: 52, width: 90, height: 40 }, confidence: 0.42 },
      { text: '12.5 KM', frame: { left: 160, top: 52, width: 120, height: 40 }, confidence: 0.92 },
      { text: '500 KCAL', frame: { left: 300, top: 52, width: 130, height: 40 }, confidence: 0.93 },
    ]);

    const parsed = parseWorkoutOcrBlocks(blocks);

    assert.equal(parsed.metrics.durationSeconds, 1215);
    assert.equal(parsed.metrics.distanceKm, 12.5);
    assert.equal(parsed.metrics.caloriesKcal, 500);
    assert.ok(parsed.lowConfidenceFields.includes('durationSeconds'));
  });
});

describe('roi-math', () => {
  it('computes crop rect accurately under cover scaling', () => {
    const crop = computeImageCropRect({
      imageWidth: 3000,
      imageHeight: 4000,
      previewWidth: 390,
      previewHeight: 600,
      roi: DEFAULT_DASHBOARD_ROI,
    });

    if (!crop) {
      assert.fail('expected crop rect');
    }
    assert.ok(crop.originX >= 0 && crop.originY >= 0);
    assert.ok(crop.originX + crop.width <= 3000);
    assert.ok(crop.originY + crop.height <= 4000);
    assert.ok(crop.width > 2000 && crop.height > 1000);
  });
});
