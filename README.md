# GymScan — 헬스장 운동기구 계기판 OCR 기록 앱

런닝머신, 천국의 계단(스텝밀), 실내 사이클 등 헬스장 운동기구의 LED/LCD 계기판을 촬영해 운동 기록을 자동으로 추출하고 로컬 SQLite에 저장하는 [Expo](https://expo.dev) 기반 앱입니다.

## 시작하기

1. 의존성 설치

   ```bash
   npm install
   ```

2. 앱 실행

   ```bash
   npx expo start
   ```

   > **참고**: 이 앱은 온디바이스 OCR(`@react-native-ml-kit/text-recognition`) 네이티브 모듈을 사용하므로, 실제 카메라 OCR은 Expo Go가 아닌 [개발 빌드(Development Build)](https://docs.expo.dev/develop/development-builds/introduction/)에서 동작합니다.

3. 개발 빌드 실행 (Android / iOS)

   ```bash
   npx expo run:android
   # 또는
   npx expo run:ios
   ```

## 검증 명령어

- **파서 단위 테스트**: `node --test src/ocr/__tests__/workout-parser.test.ts`
- **타입 체크**: `npx tsc --noEmit`
- **린트 검사**: `npx expo lint`

## 주요 문서

- [HANDOFF.md](./HANDOFF.md): 현재 구현 구조, LED 인식 파이프라인, 다음 작업 인수인계 요약
- [AGENTS.md](./AGENTS.md): Expo 개발 규칙 및 명령어 안내
- [Expo 공식 문서](https://docs.expo.dev/): Expo SDK 및 라우팅 가이드
