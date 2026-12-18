/**
 * 카메라 프리뷰 ROI에서 계기판만 크롭하고 이미지 크기와 인코딩을 조정한다.
 * 대형 이미지의 OCR 처리 비용을 줄이면서 LED 숫자의 해상도를 유지한다.
 */

import {
  type Action,
  SaveFormat,
  manipulateAsync,
} from 'expo-image-manipulator';

import { computeImageCropRect } from './roi-math';
import type { PreprocessDashboardParams } from './image-preprocessor';

const MAX_OCR_IMAGE_WIDTH = 2200;

/**
 * 촬영된 사진을 카메라 가이드 영역(ROI)으로 크롭하고 가로 최대 2200px로 리사이즈한다.
 * 배경 잡음을 줄여 LED 계기판 OCR 속도와 정확도를 높이다.
 */
export async function preprocessDashboardImage(
  params: PreprocessDashboardParams
): Promise<string> {
  const { uri, imageWidth, imageHeight, previewWidth, previewHeight, roi } =
    params;

  const actions: Action[] = [];
  let effectiveWidth = imageWidth;

  if (roi && previewWidth && previewHeight) {
    const crop = computeImageCropRect({
      imageWidth,
      imageHeight,
      previewWidth,
      previewHeight,
      roi,
    });
    if (crop) {
      actions.push({ crop });
      effectiveWidth = crop.width;
    }
  }

  if (effectiveWidth > MAX_OCR_IMAGE_WIDTH) {
    actions.push({ resize: { width: MAX_OCR_IMAGE_WIDTH } });
  }

  if (actions.length === 0) {
    return uri;
  }

  const result = await manipulateAsync(uri, actions, {
    compress: 1,
    format: SaveFormat.JPEG,
  });

  return result.uri;
}
