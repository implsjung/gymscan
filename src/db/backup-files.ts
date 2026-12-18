/**
 * 웹의 백업 파일 다운로드 및 선택 기능을 제공한다.
 * Blob URL을 만들고 사용 후 해제하며 선택된 JSON 파일을 텍스트로 반환한다.
 */

import * as DocumentPicker from 'expo-document-picker';

/** 브라우저의 다운로드 링크를 통해 파일을 저장하고 사용이 끝난 Blob URL을 해제한다. */
export async function shareBackupFile(name: string, text: string, mimeType: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 선택한 JSON 파일의 File 객체 또는 URI에서 내용을 읽는다. 취소는 null로 구분한다. */
export async function pickBackupFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/json' });
  if (result.canceled) return null;
  const asset = result.assets[0];
  return asset.file ? asset.file.text() : (await fetch(asset.uri)).text();
}
