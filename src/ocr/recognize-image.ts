import type { RawOcrResultLike } from './mlkit-adapter';

/**
 * 웹/비네이티브 환경용 OCR 폴백 함수입니다. 네이티브 빌드에서만 동작 안내 오류를 반환합니다.
 */
export async function recognizeImage(_uri: string): Promise<RawOcrResultLike> {
  throw new Error(
    '온디바이스 OCR은 Android 및 iOS 개발 빌드에서만 지원됩니다.'
  );
}
