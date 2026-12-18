/**
 * 웹에서 이미지 전처리를 실행하지 않는 플랫폼 대체 구현이다.
 * 공통 전처리 입력 구조를 정의하고 호출자가 제공한 원본 이미지 URI를 반환한다.
 */

import type { NormalizedRoi } from './roi-math';

/**
 * 계기판 이미지 전처리 함수에 전달하는 파라미터이다.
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
 * 웹/비네이티브 환경용 이미지 전처리 폴백 함수이다. 원본 URI를 그대로 반환한다.
 */
export async function preprocessDashboardImage(
  params: PreprocessDashboardParams
): Promise<string> {
  return params.uri;
}
