import * as FileSystem from 'expo-file-system/legacy';

const WORKOUT_IMAGE_DIRECTORY = 'gymscan/workout-images/';

let directoryPromise: Promise<string> | null = null;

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

/** 앱 캐시 또는 사진 선택 URI를 앱 문서 디렉터리로 복사합니다. */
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

/** GymScan이 만든 이미지 파일만 삭제합니다. */
export async function deleteWorkoutImage(uri: string | null): Promise<void> {
  if (!uri || !FileSystem.documentDirectory) return;

  const directoryUri = `${FileSystem.documentDirectory}${WORKOUT_IMAGE_DIRECTORY}`;
  if (!isWorkoutImageUri(uri, directoryUri)) return;

  await FileSystem.deleteAsync(uri, { idempotent: true });
}
