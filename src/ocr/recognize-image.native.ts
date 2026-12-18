/**
 * 이미지에서 ML Kit 라틴·한글 문자인식 결과를 추출한다.
 * 두 모델 결과를 좌표 기준으로 병합하고 한 모델만 실패한 경우 성공한 결과를 유지한다.
 */

import TextRecognition, {
  TextRecognitionScript,
} from '@react-native-ml-kit/text-recognition';

import {
  adaptMlKitResultToOcrBlocks,
  mergeOcrScriptBlocks,
} from './mlkit-adapter';
import type { OcrBlock } from '@/types/workout';

/**
 * 이미지 URI에 대해 ML Kit 라틴·한글 OCR 모델을 병렬로 실행하고,
 * 중복 영역을 정리한 블록 결과를 반환한다.
 */
export async function recognizeImage(uri: string): Promise<OcrBlock[]> {
  const [latinResult, koreanResult] = await Promise.allSettled([
    TextRecognition.recognize(uri, TextRecognitionScript.LATIN),
    TextRecognition.recognize(uri, TextRecognitionScript.KOREAN),
  ]);

  if (latinResult.status === 'rejected' && koreanResult.status === 'rejected') {
    throw latinResult.reason;
  }

  // 이미 정규화된 결과를 바로 반환해 카메라 파이프라인에서 같은 좌표 변환을 반복하지 않는다.
  return mergeOcrScriptBlocks(
    latinResult.status === 'fulfilled' ? adaptMlKitResultToOcrBlocks(latinResult.value) : [],
    koreanResult.status === 'fulfilled' ? adaptMlKitResultToOcrBlocks(koreanResult.value) : []
  );
}
