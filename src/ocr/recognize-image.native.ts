import TextRecognition, {
  TextRecognitionScript,
} from '@react-native-ml-kit/text-recognition';

import {
  adaptMlKitResultToOcrBlocks,
  mergeOcrScriptBlocks,
} from './mlkit-adapter';
import type { RawOcrResultLike } from './mlkit-adapter';

/**
 * 이미지 URI에 대해 ML Kit 라틴·한글 OCR 모델을 병렬로 실행하고,
 * 중복 영역을 정리한 블록 결과를 반환합니다.
 */
export async function recognizeImage(uri: string): Promise<RawOcrResultLike> {
  const [latinResult, koreanResult] = await Promise.all([
    TextRecognition.recognize(uri, TextRecognitionScript.LATIN),
    TextRecognition.recognize(uri, TextRecognitionScript.KOREAN),
  ]);

  return {
    blocks: mergeOcrScriptBlocks(
      adaptMlKitResultToOcrBlocks(latinResult),
      adaptMlKitResultToOcrBlocks(koreanResult)
    ),
  };
}
