/**
 * ML Kit에서 제공하는 서로 다른 사각형 및 텍스트 블록 구조를 공통 좌표 모델로 변환한다.
 * 라틴·한글 인식 결과의 겹치는 텍스트를 정리하여 운동 파서의 입력이 일관되도록 한다.
 */

import type { OcrBlock, OcrBoundingBox } from '../types/workout';

/**
 * React Native ML Kit / Vision OCR 라이브러리가 반환하는 사각형 좌표 형식이다.
 */
export interface RawOcrRectLike {
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

/**
 * OCR 꼭짓점 좌표 형식이다.
 */
export interface RawOcrPointLike {
  x: number;
  y: number;
}

/**
 * 네이티브 OCR 라이브러리의 블록/라인 원시 객체 형식이다.
 */
export interface RawOcrBlockLike {
  text?: string;
  box?: OcrBoundingBox;
  frame?: RawOcrRectLike;
  boundingBox?: RawOcrRectLike;
  rect?: RawOcrRectLike;
  cornerPoints?: readonly RawOcrPointLike[];
  confidence?: number;
  lines?: RawOcrBlockLike[];
}

/**
 * 네이티브 OCR 엔진의 전체 반환 결과 형식이다.
 */
export interface RawOcrResultLike {
  text?: string;
  blocks?: RawOcrBlockLike[];
}

/**
 * 다양한 사각형(`frame`, `boundingBox`, `rect`) 또는 `cornerPoints` 좌표를
 * 공통 `OcrBoundingBox` 형식으로 정규화한다. 좌표가 없거나 유효하지 않으면 `null`을 반환한다.
 */
export function normalizeBoundingBox(
  block: RawOcrBlockLike
): OcrBoundingBox | null {
  if (block.box) {
    return buildBox(
      block.box.left,
      block.box.top,
      block.box.right,
      block.box.bottom
    );
  }

  const rect = block.frame ?? block.boundingBox ?? block.rect;

  if (rect) {
    const left = rect.left ?? rect.x;
    const top = rect.top ?? rect.y;

    if (typeof left === 'number' && typeof top === 'number') {
      const right =
        typeof rect.right === 'number'
          ? rect.right
          : typeof rect.width === 'number'
            ? left + rect.width
            : undefined;
      const bottom =
        typeof rect.bottom === 'number'
          ? rect.bottom
          : typeof rect.height === 'number'
            ? top + rect.height
            : undefined;

      if (typeof right === 'number' && typeof bottom === 'number') {
        return buildBox(left, top, right, bottom);
      }
    }
  }

  if (Array.isArray(block.cornerPoints) && block.cornerPoints.length >= 2) {
    const xs = block.cornerPoints.map((p) => p.x);
    const ys = block.cornerPoints.map((p) => p.y);
    return buildBox(
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys)
    );
  }

  return null;
}

/**
 * 좌상단·우하단 좌표로 너비·높이·중심점을 계산해 `OcrBoundingBox`를 생성한다.
 */
function buildBox(
  left: number,
  top: number,
  right: number,
  bottom: number
): OcrBoundingBox | null {
  const width = right - left;
  const height = bottom - top;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  };
}

/**
 * 네이티브 OCR 결과를 정규화된 `OcrBlock[]`로 변환한다.
 * 계기판에서는 라벨과 숫자가 하나의 문단 블록으로 묶이는 경우가 많아 줄(`lines`) 단위를 우선 사용한다.
 */
export function adaptMlKitResultToOcrBlocks(
  result: RawOcrResultLike | RawOcrBlockLike[]
): OcrBlock[] {
  const rawBlocks = Array.isArray(result) ? result : result.blocks ?? [];
  const normalized: OcrBlock[] = [];
  let counter = 0;

  for (const block of rawBlocks) {
    const candidates =
      Array.isArray(block.lines) && block.lines.length > 0
        ? block.lines
        : [block];

    for (const item of candidates) {
      const text = item.text?.trim();
      if (!text) continue;

      const box = normalizeBoundingBox(item) ?? normalizeBoundingBox(block);
      if (!box) continue;

      normalized.push({
        id: `ocr-${counter++}`,
        text,
        box,
        confidence: item.confidence ?? block.confidence,
      });
    }
  }

  return normalized;
}

/**
 * 라틴/한글 모델의 OCR 결과를 중복 없이 병합한다.
 * 겹치는 영역은 한글이 포함된 결과를 우선하고, 그 외 계기판 라벨과 LED 숫자는 라틴 결과를 유지한다.
 */
export function mergeOcrScriptBlocks(
  latinBlocks: OcrBlock[],
  koreanBlocks: OcrBlock[]
): OcrBlock[] {
  const merged = [...latinBlocks];

  for (const koreanBlock of koreanBlocks) {
    const duplicateIndex = merged.findIndex((block) =>
      boxesOverlap(block.box, koreanBlock.box)
    );

    if (duplicateIndex === -1) {
      merged.push(koreanBlock);
      continue;
    }

    const existing = merged[duplicateIndex];
    if (/[가-힣]/.test(koreanBlock.text) && !/[가-힣]/.test(existing.text)) {
      merged[duplicateIndex] = { ...koreanBlock, id: existing.id };
    }
  }

  // 두 모델은 각각 ocr-0부터 ID를 생성한다. 병합 이후 고유 ID를 다시 부여해 값 매칭 중 다른 영역을 같은 블록으로 취급하지 않도록 한다.
  return merged.map((block, index) => ({ ...block, id: `ocr-${index}` }));
}

/**
 * 두 바운딩 박스가 작은 쪽 면적의 60% 이상 겹치는지 판별한다.
 */
function boxesOverlap(a: OcrBoundingBox, b: OcrBoundingBox): boolean {
  const intersectionWidth = Math.max(
    0,
    Math.min(a.right, b.right) - Math.max(a.left, b.left)
  );
  const intersectionHeight = Math.max(
    0,
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  );
  const intersectionArea = intersectionWidth * intersectionHeight;
  const smallerArea = Math.min(a.width * a.height, b.width * b.height);

  return smallerArea > 0 && intersectionArea / smallerArea >= 0.6;
}
