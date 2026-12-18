/**
 * Android와 iOS의 시스템 파일 선택 및 공유 API를 감싼다.
 * 텍스트 백업 파일을 캐시에 작성해 공유하고 선택한 JSON 파일 내용을 복원 모듈에 반환한다.
 */

import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

/** 시스템 공유가 가능한지 확인한 후 캐시 파일을 작성하고 사용자가 선택한 앱으로 공유한다. */
export async function shareBackupFile(name: string, text: string, mimeType: string): Promise<void> {
  if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync())) throw new Error('파일 공유를 사용할 수 없습니다.');
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, text);
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: '운동 기록 내보내기' });
}

/** 파일 선택 취소는 null을 반환한다. 선택된 파일은 읽기 가능한 앱 캐시로 복사한 뒤 텍스트로 읽는다. */
export async function pickBackupFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
  if (result.canceled) return null;
  return FileSystem.readAsStringAsync(result.assets[0].uri);
}
