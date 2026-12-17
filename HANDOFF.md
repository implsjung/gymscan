# GymScan 프로젝트 현행화

작성일: 2026-12-17

## 1. 프로젝트 요약

GymScan은 헬스장 유산소 운동기구 계기판 사진에서 운동 지표를 OCR로 읽고 사용자가 확인·수정한 뒤 기기에 저장하는 Expo / React Native 앱입니다. Android, iOS, Web을 대상으로 구성되어 있습니다.

현재 제품 흐름은 **촬영 또는 사진 선택 → 계기판 영역 전처리 → 온디바이스 OCR → 지표 검토/수정 → 운동 기록 저장**입니다. 서버 API나 계정 동기화는 없습니다.

## 2. 기술 스택 및 실행

- Expo SDK `~58.1.3`, React Native `0.88.2`, React `19.3.0`, TypeScript `~6.0.3`
- Expo Router `~58.1.0`, Expo SQLite `~58.0.19`
- Camera / Image Picker / Image Manipulator 및 `@react-native-ml-kit/text-recognition`
- Android Health Connect 패키지 `react-native-health-connect` `5.2.0`
- 패키지 매니저: npm (`package-lock.json` 있음, `bun.lock` 없음)
- 네이티브 `ios/`, `android/` 디렉터리는 저장소에 없음. `app.json` config plugin을 쓰는 CNG 구성.

```bash
npm install
npx expo start
npx expo lint
npx tsc --noEmit
npm test
```

ML Kit OCR 및 Health Connect처럼 네이티브 코드를 포함하는 기능은 Expo Go에서 사용할 수 없으므로 개발 빌드가 필요합니다. Expo SDK API와 설정을 변경하기 전에는 [SDK 58 문서](https://docs.expo.dev/versions/v58.0.0/) 및 [Expo 문서 인덱스](https://docs.expo.dev/llms.txt)를 확인합니다.

## 3. 플랫폼별 실행 및 빌드

`ios/`, `android/` 디렉터리는 저장소에 없으며 `app.json` 기반 CNG 구성입니다. 네이티브 프로젝트는 Expo가 생성하므로 직접 만들거나 수동 수정하지 않습니다.

### Android 로컬 개발 빌드

Android Studio와 Android SDK를 준비하고 기기/에뮬레이터를 연결한 뒤:

```bash
npx expo run:android
```

### iOS 로컬 개발 빌드

macOS와 Xcode에서 실행합니다:

```bash
npx expo run:ios
```

Windows에서는 로컬 iOS 빌드를 수행할 수 없습니다. macOS 접근이 없으면 EAS 클라우드 빌드를 사용합니다.

### Web 개발 및 배포 번들

```bash
npx expo start --web
npx expo export --platform web
```

`app.json`의 `expo.web.output`은 `server`이며, export 산출물은 `dist/`에 생성됩니다. 배포 환경은 서버 출력 형식을 지원해야 합니다.

### Android/iOS 클라우드 빌드

EAS 계정 로그인이 필요합니다. 현재 저장소에는 `eas.json`이 없으므로 첫 실행 때 CLI가 안내하는 빌드 프로필 설정을 완료합니다.

```bash
npx eas-cli@latest build --platform android
npx eas-cli@latest build --platform ios
```

개발 빌드 배포 시에는 개발 클라이언트와 development profile을 설정하고 `--profile development`를 지정합니다. 앱스토어용 빌드 프로필 및 서명 자격 증명은 릴리스 전에 구성해야 합니다.

세부 안내: [로컬 개발 빌드](https://docs.expo.dev/guides/local-app-development/), [스토어 빌드](https://docs.expo.dev/deploy/build-project.md), [웹 개발](https://docs.expo.dev/workflow/web.md).

## 4. 라우트와 화면 현황

라우트는 `src/app/` 아래 Expo Router 파일 기반입니다.

- `src/app/_layout.tsx`: 테마 공급자, 애니메이션 스플래시 오버레이, 탭 레이아웃
- `src/app/index.tsx`: 메인 화면. 카메라 진입, 직접 입력, 런닝머신/스텝밀 샘플 입력, 저장된 기록 목록 및 수정/삭제
- `src/app/explore.tsx`: 최근 7일 운동 횟수·시간·칼로리·거리와 기구별 횟수 요약. 화면 포커스 시 다시 조회.
- `src/components/WorkoutCamera.tsx`: 촬영, 이미지 선택, OCR 진행 및 수동 입력 전환
- `src/components/WorkoutReviewForm.tsx`: OCR 결과 확인/수정, 기구 종류·운동 일시·메모 입력 후 저장
- `src/components/WorkoutSessionList.tsx`: 가상화된 기록 목록, 수정/삭제 액션, 이어보기 및 목록 오류 UI
- `src/hooks/use-workout-sessions.ts`: 기록 목록 페이지 로딩, 전체 개수, 재조회 및 저장소 오류 상태
- `src/ocr/sample-workout-drafts.ts`: 파서 수동 확인용 런닝머신/스텝밀 샘플

탭 화면 구성은 `src/components/app-tabs.tsx` 및 플랫폼 변형 파일을 확인합니다.

## 5. OCR 처리 흐름

1. `WorkoutCamera`에서 촬영하거나 라이브러리 이미지를 선택합니다.
2. 촬영은 이미지 JPEG 품질 0.92로 요청합니다. `src/ocr/roi-math.ts`의 정규화 ROI `{ x: 0.06, y: 0.24, width: 0.88, height: 0.44 }`를 기준으로 계기판을 자릅니다. 기본 전처리 최대 너비는 1600px입니다. 이미지 종횡비/카메라 프리뷰 `cover` 보정은 `computeImageCropRect`가 담당합니다.
3. 플랫폼별 파일(`*.native.ts` / `.ts`)에서 동작을 나눕니다. 네이티브 이미지 처리는 `expo-image-manipulator`, 네이티브 OCR은 ML Kit LATIN 및 KOREAN 결과를 실행·병합합니다. 웹 구현은 네이티브 OCR 대신 지원 불가 동작을 제공합니다.
4. `src/ocr/mlkit-adapter.ts`에서 ML Kit 결과를 공통 OCR 블록으로 변환하고, `src/ocr/workout-parser.ts`가 라벨과 좌표를 이용해 운동 초안을 만듭니다.
5. 파서는 분리된 LED 토큰 병합, 값 후보의 오인식 문자 보정, 시간/소수점 구분자 추론, 라벨 근접도 기반 매칭 및 기구 종류 추론을 수행합니다. 추론한 필드는 출처와 낮은 신뢰도 표시가 제공됩니다.
6. 검토 화면에서 사용자가 값을 수정한 뒤 저장합니다. ML Kit 래퍼는 블록별 신뢰도 값을 제공하지 않아 파서의 추론 결과 및 누락 필드 검토 표시는 실제 OCR 확률 점수가 아닙니다.

파서·ROI 단위 테스트 파일은 `src/ocr/__tests__/workout-parser.test.ts`입니다.

## 6. 데이터 모델 및 저장

- 운동/지표 타입: `src/types/workout.ts`
- 네이티브: `src/db/workout-repository.native.ts`의 `gymscan_workouts.db` SQLite 파일 및 `workout_sessions` 테이블
- 웹: `src/db/workout-repository.ts`의 `localStorage` 저장소. 브라우저 저장소를 쓸 수 없는 환경에서는 메모리 폴백을 사용합니다.
- 지원 작업: 생성, 페이지네이션 조회(`limit`, `offset`), 전체 개수, ID 조회, 수정, 삭제
- 홈 화면은 30개 단위로 목록을 불러오고 아래로 스크롤할 때 다음 페이지를 추가합니다.
- 현재 기록 지표: 시간, 거리, 칼로리, 속도, 경사도, 층수, 스텝, SPM, RPM, 레벨, 와트, 심박수
- Health Connect 레코드 ID와 동기화 시간 컬럼은 기존 DB에도 자동 추가됩니다.
- 네이티브 저장 시 크롭 이미지는 앱 문서 디렉터리에 복사되며, 기존 SQLite 기록의 캐시 이미지도 조회 시 사용 가능하면 자동 이전합니다. 기록 삭제 시 GymScan 이미지 파일도 제거합니다.

## 7. Health Connect 현황

`src/health/health-connect-mapper.ts`에는 GymScan 데이터를 ExerciseSession, TotalCaloriesBurned, Distance, Steps, FloorsClimbed 레코드로 매핑하는 로직이 있습니다. Android 플랫폼 구현(`health-sync.android.ts`)은 사용 가능 여부 확인, 필요한 쓰기 권한 요청, 레코드 삽입을 제공합니다. 타 플랫폼 구현은 미지원 결과를 반환합니다. Android 권한 및 플러그인은 `app.json`에 설정되어 있습니다.

현재 메인 화면에서 Health Connect 내보내기/동기화를 호출하는 UI는 확인되지 않습니다. 따라서 코드에 서비스와 데이터베이스 동기화 상태 필드가 존재하는 것과 사용자가 화면에서 실제 내보내기를 할 수 있는 것은 별개입니다. 매핑 테스트는 `src/health/__tests__/health-connect-mapper.test.ts`에 있습니다.

## 8. 설정상 주의점 및 제약

- 카메라 권한, 사진 선택 권한, Android Health Connect 쓰기 권한, Android 최소 SDK 26 및 관련 플러그인이 `app.json`에 구성되어 있습니다.
- 네이티브 모듈 추가/설정 변경 후에는 개발 빌드를 다시 만들어야 합니다. `ios/` 및 `android/`는 자동 생성 대상이므로 직접 커밋/수정하지 않습니다.
- Web은 브라우저 로컬 저장소로 기록을 보존하지만 기기 카메라 OCR과 Android Health Connect 동작을 제공하지 않습니다. 브라우저 데이터를 지우면 저장 기록도 삭제됩니다.
- OCR 품질은 계기판의 반사, 촬영 각도, 표시 형식 및 기기 브랜드에 따라 달라질 수 있습니다. 실제 기기·실제 사진 검증은 별도로 필요합니다.
- 브라우저 저장소 용량 제한이나 사용자가 브라우저 데이터를 지우는 상황에서는 Web 기록 복구를 지원하지 않습니다.

## 9. 권장 후속 작업

1. Android 개발 빌드에서 실제 카메라 촬영, 갤러리 이미지, OCR 및 권한 흐름 검증
2. 사용자 검토 화면에서 Health Connect 가용성/권한 안내와 내보내기 동작 연결, 중복 내보내기 정책 결정
3. 다양한 제조사 계기판 사진으로 파서 케이스를 늘리고 LED 반사/플리커 전처리 개선 필요성 평가

## 10. 관련 문서 및 코드

- [README.md](./README.md): 프로젝트 소개와 빠른 시작
- [AGENTS.md](./AGENTS.md): 프로젝트 작업 규칙
- [Expo SDK 58 문서](https://docs.expo.dev/versions/v58.0.0/)
- [Expo 문서 인덱스](https://docs.expo.dev/llms.txt)
- [Expo Router 소개](https://docs.expo.dev/router/introduction.md)
- `src/ocr/`, `src/db/`, `src/health/`, `src/app/`
