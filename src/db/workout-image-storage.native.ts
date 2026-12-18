/**
 * 촬영 이미지가 캐시에서 삭제되지 않도록 앱 문서 디렉터리에 이동하는 파일 관리 모듈이다.
 * 앱이 만든 이미지 경로만 삭제하며 디렉터리 초기화 요청을 재사용한다.
 */

import * as FileSystem from 'expo-file-system/legacy';

const WORKOUT_IMAGE_DIRECTORY = 'gymscan/workout-images/';

let directoryPromise: Promise<string> | null = null;

/** 앱 문서 파일 디렉터리를 최초 요청에서 준비한다. 진행 중인 초기화 Promise를 공유하고 실패한 경우 재시도할 수 있게 한다. */
function getWorkoutImageDirectory(): Promise<string> {
  if (!directoryPromise) {
    directoryPromise = (async () => {
      if (!FileSystem.documentDirectory) {
        throw new Error('앱 문서 디렉터리를 사용할 수 없습니다.');
      }

      const directoryUri = `${FileSystem.documentDirectory}${WORKOUT_IMAGE_DIRECTORY}`;
      const info = await FileSystem.getInfoAsync(directoryUri);
      if (!info.exists) {
        await FileSystem.makeDirectoryAsync(directoryUri, { intermediates: true });
      }
      return directoryUri;
    })().catch((error: unknown) => {
      directoryPromise = null;
      throw error;
    });
  }
  return directoryPromise;
}

function isWorkoutImageUri(uri: string, directoryUri: string): boolean {
  return uri.startsWith(directoryUri);
}

/** 앱 캐시 또는 사진 선택 URI를 앱 문서 디렉터리로 복사한다. */
export async function persistWorkoutImage(uri: string | null): Promise<string | null> {
  if (!uri) return null;

  const directoryUri = await getWorkoutImageDirectory();
  if (isWorkoutImageUri(uri, directoryUri)) {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists ? uri : null;
  }

  const sourceInfo = await FileSystem.getInfoAsync(uri);
  if (!sourceInfo.exists) return null;

  const fileName = `workout-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const destinationUri = `${directoryUri}${fileName}`;
  await FileSystem.copyAsync({ from: uri, to: destinationUri });
  return destinationUri;
}

/** GymScan이 만든 이미지 파일만 삭제한다. */
export async function deleteWorkoutImage(uri: string | null): Promise<void> {
  if (!uri || !FileSystem.documentDirectory) return;

  const directoryUri = `${FileSystem.documentDirectory}${WORKOUT_IMAGE_DIRECTORY}`;
  if (!isWorkoutImageUri(uri, directoryUri)) return;

  await FileSystem.deleteAsync(uri, { idempotent: true });
}
