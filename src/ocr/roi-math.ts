/**
 * 카메라 프리뷰의 정규화 ROI를 실제 사진의 픽셀 좌표로 변환하는 순수 기하 계산 모듈이다.
 * cover 스케일링과 이미지 경계를 반영하여 유효한 크롭 사각형만 반환한다.
 */

/**
 * 카메라 프리뷰 컨테이너 기준 정규화([0, 1])된 관심 영역(ROI) 좌표이다.
 */
export interface NormalizedRoi {
  /** 프리뷰 너비 기준 왼쪽 시작 비율([0, 1]). */
  x: number;
  /** 프리뷰 높이 기준 위쪽 시작 비율([0, 1]). */
  y: number;
  /** 프리뷰 너비 기준 영역 너비 비율([0, 1]). */
  width: number;
  /** 프리뷰 높이 기준 영역 높이 비율([0, 1]). */
  height: number;
}

/**
 * 이미지 크롭에 사용하는 픽셀 단위 사각형 영역이다.
 */
export interface PixelCropRect {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/**
 * 런닝머신·천국의 계단·사이클 LED 계기판 비율에 맞춘 기본 가이드 영역이다.
 */
export const DEFAULT_DASHBOARD_ROI: NormalizedRoi = {
  x: 0.06,
  y: 0.24,
  width: 0.88,
  height: 0.44,
};

/**
 * 카메라 프리뷰의 `cover` 비율 맞춤 스케일링을 반영해,
 * 정규화된 프리뷰 ROI를 실제 촬영 이미지의 픽셀 크롭 영역으로 변환한다.
 */
export function computeImageCropRect(params: {
  imageWidth: number;
  imageHeight: number;
  previewWidth: number;
  previewHeight: number;
  roi: NormalizedRoi;
}): PixelCropRect | null {
  const { imageWidth, imageHeight, previewWidth, previewHeight, roi } = params;

  if (
    imageWidth <= 0 ||
    imageHeight <= 0 ||
    previewWidth <= 0 ||
    previewHeight <= 0
  ) {
    return null;
  }

  const scale = Math.max(
    previewWidth / imageWidth,
    previewHeight / imageHeight
  );
  const displayedWidth = imageWidth * scale;
  const displayedHeight = imageHeight * scale;
  const offsetX = (displayedWidth - previewWidth) / 2;
  const offsetY = (displayedHeight - previewHeight) / 2;

  const rawLeft = (roi.x * previewWidth + offsetX) / scale;
  const rawTop = (roi.y * previewHeight + offsetY) / scale;
  const rawWidth = (roi.width * previewWidth) / scale;
  const rawHeight = (roi.height * previewHeight) / scale;

  const originX = Math.max(0, Math.min(imageWidth - 1, Math.round(rawLeft)));
  const originY = Math.max(0, Math.min(imageHeight - 1, Math.round(rawTop)));
  const maxWidth = imageWidth - originX;
  const maxHeight = imageHeight - originY;
  const width = Math.max(1, Math.min(maxWidth, Math.round(rawWidth)));
  const height = Math.max(1, Math.min(maxHeight, Math.round(rawHeight)));

  if (width < 32 || height < 32) {
    return null;
  }

  return { originX, originY, width, height };
}
