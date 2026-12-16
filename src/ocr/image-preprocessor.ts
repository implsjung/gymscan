import type { NormalizedRoi } from './roi-math';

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
 * 웹/비네이티브 환경용 이미지 전처리 폴백 함수입니다. 원본 URI를 그대로 반환합니다.
 */
export async function preprocessDashboardImage(
  params: PreprocessDashboardParams
): Promise<string> {
  return params.uri;
}
