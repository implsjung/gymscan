/**
 * 네이티브 OCR 엔진이 없는 환경에서 호출 가능한 모듈이다.
 * 웹 등에서 OCR 요청이 발생하면 기능을 사용할 수 없는 이유를 명확하게 반환한다.
 */

import type { OcrBlock } from '@/types/workout';

/**
 * 웹/비네이티브 환경용 OCR 폴백 함수이다. 네이티브 빌드에서만 동작 안내 오류를 반환한다.
 */
export async function recognizeImage(_uri: string): Promise<OcrBlock[]> {
  throw new Error(
    '온디바이스 OCR은 Android 및 iOS 개발 빌드에서만 지원됩니다.'
  );
}
