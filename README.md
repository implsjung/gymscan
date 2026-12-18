# GymScan

헬스장 유산소 운동기구의 계기판을 촬영하면 OCR로 운동 지표를 추출하고, 확인한 기록을 저장해 운동 성과를 추적하는 Expo / React Native 앱입니다.

## 주요 기능

- 런닝머신, 천국의 계단, 실내 사이클, 일립티컬, 로잉머신 계기판 촬영 및 온디바이스 OCR
- 이미지 전처리, 한글·라틴 모델 병합, LED 숫자 보정, 사용자가 수정한 값의 로컬 학습
- 운동 기록 직접 입력, 검토·수정·삭제, 이미지 보관
- 최근 7일 그래프, 월별 달력, 주간 목표·달성률, 기구별 최고 기록, 이전 기록 비교, 연속 운동 및 출석 일수
- Android Health Connect 자동·수동 전송, 실패 대기열 및 재시도 (삼성 헬스 연동)
- CSV 내보내기, JSON 운동 기록 백업·복원
- 매일 운동 및 목표 달성 알림, Android·iOS 홈 화면 위젯과 촬영 바로가기
- GymScan 전용 운동 스캔 심볼과 약 1.2초 런닝머신·계기판 스캔 시작 애니메이션

홈, 운동 요약, 설정 탭에서 기능을 이용할 수 있습니다. 상세 동작과 데이터 매핑은 [전체 기능명세서](./FUNCTIONAL_SPEC.md)를 참고하세요.

## 개발 환경

| 항목 | 현재 구성 |
| --- | --- |
| Expo | SDK 58 (`~58.1.3`) |
| React Native / React | `0.88.2` / `19.3.0` |
| 언어 | TypeScript `~6.0.3` |
| 라우팅 | Expo Router |
| 저장소 | Expo SQLite / 웹 localStorage |
| 패키지 매니저 | npm (`package-lock.json`) |
| Android 앱 ID | `com.anonymous.gymscan` |

```bash
npm install
npx expo start
```

### Android

Android Studio와 Android SDK를 준비하고 USB 디버깅 가능한 기기 또는 에뮬레이터를 연결합니다.

```bash
npx expo run:android
```

현재 Windows 빌드 설정은 `app.config.js`에서 CMake 3.31.6을 지정합니다. Android SDK Manager의 SDK Tools에서 **Show Package Details**를 켜고 해당 버전을 설치합니다. 현재 빌드에 사용된 Android SDK 구성은 compileSdk 37, targetSdk 36, minSdk 26, Build Tools 37.0.0, NDK 27.1.12297006 및 Gradle 9.4.1입니다.

이미 빌드한 디버그 APK를 설치하려면, 프로젝트 루트에서 다음을 실행합니다.

```powershell
adb devices
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
npx expo start
```

`adb install -r`은 같은 패키지 ID 및 서명으로 기존 앱을 업데이트하므로 로컬 운동 기록을 유지합니다. 디버그 APK는 Metro 개발 서버와 함께 사용합니다. 네이티브 모듈을 추가하거나 제거했다면 이전 APK를 사용하지 말고 새로 빌드한 앱을 설치해야 합니다.

### iOS

macOS와 Xcode에서 다음을 실행합니다. Windows에서는 iOS 로컬 빌드 대신 EAS를 사용합니다.

```bash
npx expo run:ios
```

### Web

```bash
npx expo start --web
npx expo export --platform web
```

웹은 직접 입력, 기록 관리, 성과 분석, CSV·JSON 백업을 지원합니다. ML Kit OCR, Health Connect, 기기 알림, 홈 화면 위젯은 네이티브 기능입니다. `app.json`의 `expo.web.output`이 `server`이므로 배포 시 서버 출력을 지원하는 실행 환경이 필요합니다. 기본 산출물은 `dist/`입니다.

## 네이티브 빌드와 CNG

`android/` 및 `ios/`는 Git에서 제외된 자동 생성 디렉터리입니다. 네이티브 설정은 `app.json`, `app.config.js` 및 Expo config plugin으로 관리합니다. ML Kit, Health Connect, 알림, 위젯, 파일 공유 등은 새 네이티브 빌드에서 확인합니다.

네이티브 설정을 변경하면 필요한 플랫폼에서 Expo prebuild를 실행한 뒤 앱을 다시 빌드합니다. SDK 58의 기본 prebuild는 생성 폴더를 재생성하므로 Android Studio, Gradle 등에서 해당 폴더를 사용 중이면 먼저 파일 잠금을 해제합니다. `--no-clean`은 기존 프로젝트에 적용 가능한 변경을 반영할 때만 사용합니다.

```bash
npx expo prebuild --platform android
npx expo run:android
```

[Expo CNG 공식 문서](https://docs.expo.dev/workflow/continuous-native-generation/), [로컬 디버그 빌드](https://docs.expo.dev/guides/local-app-development/)

## 스토어용 클라우드 빌드 (EAS)

프로젝트에 현재 `eas.json`이 없으므로 배포 전 EAS 계정, 빌드 프로필, 서명 자격 증명을 구성해야 합니다.

```bash
npx eas-cli@latest build --platform android
npx eas-cli@latest build --platform ios
```

스토어 배포용 빌드 및 제출은 아직 검증하지 않았습니다.

## 검사

```bash
npx expo lint
npx tsc --noEmit
npm test
```

2026-12-19 현재 린트 및 타입 검사, OCR·Health Connect 매핑·운동 분석 테스트 22개, Android 디버그 빌드, Android·Web 번들 생성이 모두 통과했습니다. 최신 디버그 APK의 연결된 Android 휴대폰 설치 및 앱 시작 로그도 확인했습니다. 실제 계기판 OCR, 삼성 헬스 표시, 예약 알림 및 위젯 동작은 개별 실기기 검증이 필요합니다.

## 문서

- [FUNCTIONAL_SPEC.md](./FUNCTIONAL_SPEC.md): 전체 기능명세, 데이터 항목, 플랫폼 지원 및 인수 기준
- [HANDOFF.md](./HANDOFF.md): 현재 구현 구조, 빌드 환경, 검증 결과 및 제약 사항
- [AGENTS.md](./AGENTS.md): 프로젝트 작업 규칙과 승인·검토 절차
- [Expo SDK 58 문서](https://docs.expo.dev/versions/v58.0.0/)
