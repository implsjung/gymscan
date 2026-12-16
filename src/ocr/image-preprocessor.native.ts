import {
  type Action,
  SaveFormat,
  manipulateAsync,
} from 'expo-image-manipulator';

import { computeImageCropRect, type NormalizedRoi } from './roi-math';

const MAX_OCR_IMAGE_WIDTH = 1600;

/**
 * 계기판 이미지 전처리 함수에 전달하는 파라미터입니다.
 */
export interface PreprocessDashboardParams {
  uri: string;
  imageWidth: number;
  imageHeight: number;
  previewWidth?: number;
  previewHeight?: number;
  roi?: NormalizedRoi;
}

/**
 * 촬영된 사진을 카메라 가이드 영역(ROI)으로 크롭하고 가로 최대 1600px로 리사이즈합니다.
 * 배경 잡음을 줄여 LED 계기판 OCR 속도와 정확도를 높입니다.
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
    compress: 0.92,
    format: SaveFormat.JPEG,
  });

  return result.uri;
}
