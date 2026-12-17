# GymScan

헬스장 유산소 운동기구 계기판을 촬영해 운동 지표를 추출하고, 사용자가 확인한 기록을 기기에 저장하는 Expo / React Native 앱입니다.

## 개발 실행

```bash
npm install
npx expo start
```

필요하면 실행 중 터미널에서 `a`(Android), `i`(iOS), `w`(Web)를 선택합니다. ML Kit OCR은 네이티브 모듈을 사용하므로 실제 OCR 기능은 Expo Go가 아닌 개발 빌드에서 확인해야 합니다.

## 플랫폼별 개발 빌드

네이티브 빌드는 프로젝트의 CNG 설정(`app.json`)에서 생성됩니다. `ios/`와 `android/` 디렉터리를 직접 수정하지 않습니다.

### Android

Android Studio와 Android SDK가 설치된 환경에서:

```bash
npx expo run:android
```

연결된 Android 기기 또는 에뮬레이터에 로컬 개발 빌드를 생성하고 실행합니다.

### iOS

macOS와 Xcode가 설치된 환경에서:

```bash
npx expo run:ios
```

iOS 시뮬레이터 또는 연결된 기기용 로컬 개발 빌드를 생성하고 실행합니다. Windows에서는 로컬 iOS 빌드를 만들 수 없으므로 EAS 클라우드 빌드를 사용합니다.

### Web

개발 서버:

```bash
npx expo start --web
```

웹 배포용 번들:

```bash
npx expo export --platform web
```

정적/서버 출력은 `app.json`의 `expo.web.output` 설정을 따르며 현재 값은 `server`입니다. 출력 결과는 `dist/`에 생성됩니다.

## 스토어용 네이티브 빌드 (EAS)

네이티브 개발 환경 없이 클라우드 빌드를 만들 수 있습니다. EAS 계정 로그인이 필요합니다. 저장소에는 현재 `eas.json`이 없습니다. 첫 빌드 시 CLI가 기본 production 프로필을 생성하며, 개발 빌드나 별도 배포 방식이 필요하면 `eas.json`에 프로필을 추가합니다.

```bash
npx eas-cli@latest build --platform android
npx eas-cli@latest build --platform ios
```

Android 스토어 빌드는 기본적으로 AAB, iOS 스토어 빌드는 IPA로 생성됩니다. 개발용 빌드는 development profile과 개발 클라이언트 설정을 구성한 뒤 `--profile development`를 지정합니다. 앱스토어 제출은 빌드 후 별도로 진행합니다.

## 검사

```bash
npx expo lint
npx tsc --noEmit
npm test
```

## 문서

- [HANDOFF.md](./HANDOFF.md): 구현 구조, 데이터 흐름, 알려진 제약 및 후속 작업
- [AGENTS.md](./AGENTS.md): 프로젝트 개발 규칙
- [Expo SDK 58 문서](https://docs.expo.dev/versions/v58.0.0/)
