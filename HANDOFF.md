# GymScan 프로젝트 현행화

갱신일: 2026-12-19

## 다음 에이전트 시작 지점

- 최신 작업은 GymScan 화면의 단순한 UI 정리와 네이티브 하단 탭 아이콘 변경이다.
- `src/components/app-tabs.tsx`에서 홈은 SF `house`/Material `home`, 요약은 SF `chart.bar`/Material `insert_chart_outlined`, 설정은 SF `slider.horizontal.3`/Material `tune` 아이콘을 사용한다. 선택 아이콘과 색상은 Expo Router NativeTabs가 처리한다.
- 앱이 Android 디버그 빌드 및 연결 기기에 재설치되었는지 아래 검증 결과를 확인한다. 설치 이후 기기에서 탭별 표시 및 탐색은 직접 확인하지 않았다면 검증 완료로 기록하지 않는다.
- 최근 UI 단순화는 홈, 운동 요약, 설정의 간격·색상·카드·버튼에 반영됐다. 기록 저장·Health Connect·백업 기능의 흐름을 변경하지 않았다.
- 2026-12-19 UI 재정리에서 홈 소개 영역을 촬영 중심의 밝은 패널로 바꾸고, 최근 기록 제목·개수 표시를 분리했다. 요약 지표 타일·그래프·목표 카드를 테두리 없이 부드러운 표면으로 정돈했다. 설정에서는 저장을 주요 파란 버튼으로 두고 도구 동작은 보조 버튼으로 구분했다.
- 이어서 작업할 때 이 파일과 `AGENTS.md`, `FUNCTIONAL_SPEC.md`를 먼저 읽고 현재 워킹 트리 변경을 보존한다. Expo SDK 58 API는 버전 고정 공식 문서를 확인한다.
- 런처 아이콘은 `assets/images/gymscan-app-icon.png`로 통일했다. `app.json` 공통·iOS 아이콘과 Android adaptive foreground를 이 이미지로 연결하고 Android 배경색은 `#071426`으로 맞췄다. iOS 자산 카탈로그 방식 대신 Expo가 정사각형 PNG 아이콘을 생성하도록 설정했다.

## 1. 프로젝트 현황

GymScan은 유산소 운동기구 계기판을 OCR로 읽고 사용자 검토 후 운동 기록을 로컬에 저장하는 Expo / React Native 앱이다. 운동 분석, 목표 관리, 운동 알림, 홈 화면 위젯, 백업·복원과 Android Health Connect 연동을 제공한다. 별도의 서버나 사용자 계정은 사용하지 않는다.

현재 기능은 [FUNCTIONAL_SPEC.md](./FUNCTIONAL_SPEC.md)를 기준으로 관리한다. 앱은 Android, iOS, Web 경로를 제공하며 플랫폼별 네이티브 제약이 있다.

## 2. 기술 스택 및 빌드 설정

| 구분 | 현재 버전 또는 설정 |
| --- | --- |
| Expo | `~58.1.3` (SDK 58) |
| React Native / React | `0.88.2` / `19.3.0` |
| TypeScript | `~6.0.3`, strict, noUnusedLocals, noUnusedParameters |
| Expo Router / SQLite | `~58.1.0` / `~58.0.19` |
| ML Kit OCR | `@react-native-ml-kit/text-recognition` `^2.0.0` |
| Health Connect | `react-native-health-connect` `5.2.0` |
| 알림 | `expo-notifications` `~58.1.12` |
| 위젯 | `expo-widgets` `~58.0.34`, `@expo/ui` `~58.1.2` |
| 백업 파일 | `expo-sharing` `~58.0.24`, `expo-document-picker` `~58.0.5` |
| 앱 ID | Android `com.anonymous.gymscan`, iOS 동일 bundle identifier |
| Android build | Gradle 9.4.1, minSdk 26, compileSdk 37, targetSdk 36, Build Tools 37.0.0, NDK 27.1.12297006, CMake 3.31.6 (Windows) |
| Web | 서버 출력(`expo.web.output: server`) |

npm 프로젝트로 `package-lock.json`을 사용한다. `android/`, `ios/`는 CNG 자동 생성 대상이며 Git에서 제외한다. 현재 로컬 작업공간에는 Android 생성 디렉터리가 있다. `app.json`과 `app.config.js`가 네이티브 설정의 기준이다. Windows에 적용되는 CMake 버전은 `app.config.js`에서 지정한다.

### 2.1 로컬 실행 및 재빌드

```bash
npm install
npx expo start
npx expo run:android
```

Android SDK Manager에서 CMake 3.31.6 및 필요한 SDK/NDK를 설치한다. iOS 로컬 빌드는 macOS에서 `npx expo run:ios`로 실행한다. Web은 `npx expo start --web` 또는 `npx expo export --platform web`을 사용한다.

네이티브 모듈 및 플러그인 변경 후에는 새 네이티브 빌드가 필요하다. 필요한 경우 SDK 58의 `npx expo prebuild --platform android` 명령으로 생성 프로젝트를 갱신한다. 기본 prebuild는 생성 폴더를 정리하므로 Windows에서 Android Studio나 Gradle 보고서 파일 사용 중이면 먼저 잠금을 해제한다. 기존 생성 폴더가 있는 경우 새 설정이 실제로 반영됐는지 확인한다.

### 2.2 Android 디버그 APK 설치

직접 빌드한 현재 산출물은 `android/app/build/outputs/apk/debug/app-debug.apk`에 있다. 연결된 기기에 기존 기록을 유지하여 업데이트할 때는 다음 명령을 사용한다.

```powershell
adb devices
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
npx expo start
```

현재 설치 및 실행 확인은 기기에서 완료했다. 디버그 APK는 Metro 개발 서버의 JavaScript 번들과 함께 실행되므로, 네이티브 라이브러리가 추가된 앱의 기존 바이너리에 새 JS만 전달하면 네이티브 모듈 누락 오류가 발생할 수 있다.

클라우드 배포는 EAS를 사용한다. 현재 `eas.json`이 없고 스토어 서명·제출은 검증하지 않았다. [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/), [CNG](https://docs.expo.dev/workflow/continuous-native-generation/), [Expo 로컬 빌드](https://docs.expo.dev/guides/local-app-development/) 문서를 참고한다.

## 3. 디렉터리 및 화면 구조

| 경로 | 책임 |
| --- | --- |
| `src/app/_layout.tsx` | 루트 테마, 시작 스플래시, 알림 초기화, 탭 레이아웃 |
| `src/app/index.tsx` | 홈, 촬영·입력·검토 흐름, 로컬 저장 및 선택적 자동 전송 |
| `src/app/explore.tsx` | 운동 요약 데이터 스냅샷 조회, 분석 컴포넌트 연결 |
| `src/app/settings.tsx` | 목표, OCR 학습, Health Connect, 알림, 백업, 위젯 설정 |
| `src/components/WorkoutCamera.tsx` | 촬영·앨범 선택, 프리뷰 가이드, OCR 실행 |
| `src/components/WorkoutReviewForm.tsx` | 지표·운동기구·일시·메모 편집 및 검증 |
| `src/components/WorkoutSessionList.tsx` | 가상화 목록, 메모이제이션된 기록 카드, 수정·삭제·전송 버튼 |
| `src/components/WorkoutSummaryVisuals.tsx` | 최근 7일 지표 막대그래프, 날짜 선택 월간 달력 |
| `src/components/ProgressDashboard.tsx` | 목표, 연속 운동 일수, 개인 최고 기록 및 직전 운동 비교 |
| `src/components/app-tabs*.tsx` | 네이티브 및 웹 탭 구현 |
| `src/components/animated-icon*.tsx` | GymScan 시작 심볼, 런닝머신·계기판 스캔 애니메이션 및 페이드 오버레이 |
| `src/hooks/use-workout-sessions.ts` | 페이지 조회, 총 수량, 새로고침 및 오래된 요청 응답 차단 |
| `src/analytics/workout-stats.ts` | 현지 날짜, 주간 합계, 연속 일수, 동일 기구 이력 계산 |
| `src/constants/workout.ts` | 공통 기구명과 시·분·초 표기 규칙 |
| `src/types/workout.ts` | OCR, 입력, 저장 기록 및 최소 통계 모델 |
| `src/db/` | SQLite 및 웹 저장소, 이미지, 설정, 백업·복원 |
| `src/ocr/` | ROI, ML Kit 어댑터, 파서, 로컬 보정 학습 |
| `src/health/` | Health Connect 매퍼·권한·전송 및 영구 대기열 |
| `src/notifications/` | 네이티브 알림 및 웹 대체 구현 |
| `src/widgets/` | Android/iOS 위젯, 주간 스냅샷 갱신, 웹 대체 구현 |

## 4. OCR 및 기록 저장 흐름

1. 카메라 사진은 JPEG 품질 1로 요청하고 프리뷰 ROI `{ x: 0.06, y: 0.24, width: 0.88, height: 0.44 }`를 실제 사진 좌표로 변환한다. 전처리는 가로 최대 2200px로 조정하고 JPEG 품질 1을 유지한다.
2. 네이티브 ML Kit 라틴·한글 모델을 병렬로 실행한다. 한 모델이 실패하면 다른 모델의 성공 결과를 사용하며, 좌표를 한 번만 정규화하고 충돌 없는 ID를 생성한다.
3. 파서는 단위·시간 형식 우선 추출, 7세그먼트 LED 숫자 병합 및 문자 보정, 라벨과 값의 근접도 매칭, 기구 추론을 수행한다. 고정된 정규식 및 값 블록 분류를 재사용한다.
4. 전처리 이미지의 인식이 실패하거나 확인 필요 항목이 남으면 원본 인식을 시도한다. 지표 수와 확인 필요 항목에 따라 결과를 비교한다. OCR 인식 결과의 신뢰도 표시에는 파서의 추론 및 누락 판단도 포함된다.
5. 로컬 학습은 같은 기구·지표·원본 값에서 동일한 수정을 두 번 이상 확인하면 낮은 신뢰도 값에 제안을 적용한다. 원본과 보정 출처를 보존하며 사용자의 수정 또는 거부를 다시 반영한다.
6. 검토 화면에서 운동 종류, 숫자, 운동 일시, 메모를 검증한 뒤 SQLite에 저장한다. 저장 및 촬영 중 연속 탭은 ref 잠금으로 차단한다.
7. 로컬 저장 성공 후 운동 요약, 위젯, 목표 알림 및 설정된 Health Connect 자동 전송을 연결한다. 외부 전송 실패는 로컬 저장 실패로 처리하지 않는다.

## 5. 저장소 및 성능 최적화

- `gymscan_workouts.db`의 `workout_sessions` 테이블을 사용한다. SQLite WAL을 활성화하고 이전 버전의 Health Connect 컬럼을 자동 추가한다.
- 지원 지표는 시간, 거리, 칼로리, 속도, 경사도, 층수, 스텝, SPM, RPM, 레벨, 와트, 심박수다. 누락값은 `null`로 저장한다.
- 홈 목록은 `limit`, `offset`으로 30개씩 조회하고 이전 요청 버전의 응답을 차단한다. 삭제 시 앱이 소유한 이미지 파일을 정리한다.
- 네이티브 계기판 이미지는 앱 문서 디렉터리에 보관한다. 기존 캐시 URI는 가능한 경우 자동 이전한다.
- 요약 화면은 `listWorkoutStatsInRange`를 호출해 이미지 URI, OCR 원문, 메모를 제외한 통계용 필드만 가져온다. 하나의 스냅샷을 그래프, 월별 달력, 목표 및 개인 기록이 공유한다. 월별 그룹을 메모리에서 재사용하므로 달력 이동마다 SQLite를 다시 조회하지 않는다.
- 날짜 범위 조회에는 `julianday(exercised_at)` 표현식 인덱스를 추가한다. 인덱스 생성이 불가능한 이전 데이터에서도 조회를 계속한다. 메모리 SQLite 검증에서 해당 인덱스가 사용되는 실행 계획을 확인했다.
- `src/db/preferences-store.native.ts`는 Expo SQLite KV 저장소를 사용한다. Web은 브라우저 localStorage 및 메모리 대체 저장소를 사용한다.

| 저장 키 | 용도 |
| --- | --- |
| `gymscan.preferences.v1` | 주간 목표, 자동 전송 여부, 알림 설정, OCR 학습 여부 |
| `gymscan.ocr-corrections.v1` | OCR 보정 규칙 |
| `gymscan.health-queue.v1` | 대기 중인 기록 ID 및 실패 메시지 |
| `gymscan.goal-notified.<주간 시작일>` | 목표 달성 알림 중복 방지 |

사용자 설정 및 대기열은 형식을 검사하고 읽을 수 없는 값은 기본값 또는 빈 상태로 처리한다.

## 6. Health Connect 및 삼성 헬스

Android Health Connect 연동이 홈 저장 흐름과 기록 목록, 설정 탭에 연결되어 있다. 신규 기록 저장 시 기본 자동 전송이 활성화되어 있으며 설정에서 끌 수 있다. 이전 기록은 목록의 전송 버튼으로 보낼 수 있다.

- `health-connect-mapper.ts`는 운동 세션, 총 칼로리, 거리, 걸음·스텝, 오른 층수 레코드를 생성한다. 시간은 운동 일시를 종료 시각으로 사용하고 운동 시간이 누락되면 60초를 기본값으로 사용한다.
- 라이브러리의 단일 유형 삽입 제한 때문에 `insertRecords`는 레코드별로 순차 호출한다. 모든 항목이 성공한 경우에만 동기화 완료 시각을 기록한다.
- ID와 지표 유형별 `clientRecordId`, 로컬 수정 시각의 `clientRecordVersion`을 이용해 재전송 중복을 방지한다.
- 자동·수동 요청은 직렬화하며, 최종 완료 시 수정 버전이 일치하는지 검사한다. 부분 실패는 내장 영구 대기열에 저장한다. 홈 포커스/앱 활성화 시 자동 재시도를 수행하며 동일한 자동 재시도 요청은 병합한다.
- 삼성 헬스의 Health Connect 읽기 권한을 사용자에게 별도로 허용해야 한다. 기기의 실제 삼성 헬스 기록 표시 여부는 별도 검증 대상이다.

현재 단방향 내보내기만 지원한다. 이미 전송된 보조 기록의 삭제, 로컬 삭제에 따른 외부 삭제, 삼성 헬스에서의 운동 데이터 가져오기는 구현 범위에 포함되지 않는다.

## 7. 알림·위젯·백업

- 설정의 목표 시간과 알림 시간을 사용하여 로컬 매일 운동 알림을 예약한다. 알림이 활성화된 상태에서 세 목표를 모두 달성하면 같은 주에 한 번 목표 달성 알림을 전송한다.
- Android와 iOS용 위젯은 `WorkoutWidget` 앱 설정과 플랫폼별 TSX 레이아웃으로 구성한다. 주간 운동 횟수, 목표, 운동 시간을 표시한다. 촬영 링크 `gymscan:///?scan=1`로 홈의 카메라 화면에 이동한다. 앱 진입, 운동 저장·삭제, 설정 저장, 복원, 수동 갱신 때 스냅샷을 업데이트한다.
- CSV는 운동 수치와 메모를 포함하며, JSON 백업은 운동 기록과 OCR 원문, 확인 필요 필드를 포함한다. JSON 복원 전에 데이터 형식을 검증하고 일시·기구·지표·메모가 일치하는 기록을 건너뛴다. 복원 후 자동으로 Health Connect에 내보내지 않는다.
- 이미지 파일, 개인 설정, 알림 예약 ID, OCR 학습 규칙 및 외부 헬스 연동 ID는 운동 기록 JSON 백업에 포함하지 않는다.

## 8. 정리 및 유지보수 현황

- 미사용 Expo 초기 템플릿 소스 7개, 관련 미사용 이미지 7개 및 `expo-web-browser` 직접 의존성을 제거했다.
- 공통 기구명, 시간 형식 및 날짜 집계 로직을 통합했다. 전체 애플리케이션·테스트 소스 55개 파일에 역할과 핵심 동작을 한국어 비존댓말 주석으로 기록했다.
- TypeScript의 `noUnusedLocals`, `noUnusedParameters`를 활성화하여 미사용 선언을 검출한다.
- `npm test`는 OCR 파서·ROI·ML Kit 정규화, Health Connect 데이터 매핑, 운동 분석을 실행한다.
- 시작 화면은 `assets/images/gymscan-splash-mark.png`의 전용 심볼과 네이비 배경(`#071426`)을 사용한다. 정적 네이티브 화면은 `app.json`의 Expo SplashScreen 플러그인이 관리한다. 앱 내부의 런닝머신, 달리는 실루엣, 계기판 및 스캔 라인은 Reanimated의 단일 진행값으로 약 1.2초 동안 실행하며 종료 후 오버레이를 제거한다. 시스템 동작 감소 설정을 켜면 애니메이션을 생략한다. 기존 Expo 로고 및 스플래시 이미지의 미사용 파일을 제거했다.

## 9. 검증 결과

| 검사 | 2026-12-19 결과 |
| --- | --- |
| `npx expo lint` | 통과 |
| `npx tsc --noEmit` | 통과 (미사용 선언 검사 포함) |
| `npm test` | 22개 통과, 실패 0 |
| SQLite 범위 조회 실행 계획 | 날짜 표현식 인덱스 사용 확인 (메모리 SQLite) |
| Android · Web 번들 생성 | 성공 |
| Android arm64-v8a 디버그 APK | 빌드 성공 |
| 연결된 Android 기기 업데이트 설치 | `adb install -r` 성공, 최신 설치 시각 확인 |
| 연결된 Android 앱 시작 | `Running "main"` 및 최상위 Activity 확인, 검사한 시작 로그에서 React Native 오류 미발견 |
| 탭 아이콘 변경 | Expo Router SDK 58 공식 Native Tabs API에 맞춰 SF Symbols와 Material 아이콘 적용, lint 및 TypeScript 통과 |
| 런처 아이콘 갱신 | 공통·iOS PNG 및 Android adaptive icon 설정 갱신, Android prebuild·arm64 디버그 빌드·연결 기기 재설치 성공 (2026-12-19) |
| iOS 실기기 및 배포 빌드 | 미검증 |

Gradle/CMake 및 일부 라이브러리의 deprecation 경고는 남아 있지만 현재 Android 디버그 빌드는 성공했다. APK 설치 후 기능별 실기기 동작까지 모두 검증했다는 의미는 아니다.

## 10. 후속 검증 및 제약

1. 여러 제조사의 실제 운동기구 사진으로 촬영·앨범 OCR 및 학습 보정을 확인한다. 정확도는 반사, 초점, 화면 주사와 기구 종류에 따라 달라질 수 있다.
2. Android에서 Health Connect 권한 승인·거부, 실제 삼성 헬스 읽기 및 부분 실패 재시도를 확인한다.
3. 실제 예약 시간의 알림, Android/iOS 홈 화면 위젯, 딥링크, 다운로드·복원 시나리오를 확인한다.
4. macOS/EAS에서 iOS 빌드·실기기를 검증하고 스토어 배포 시 개인정보 및 Health Connect 정책 등 필요한 배포 설정을 완료한다.
5. 웹 저장소 삭제 시 운동 기록이 사라질 수 있으므로 JSON 백업으로 운동 데이터를 보관한다. 웹에서는 네이티브 OCR·Health Connect·알림·위젯이 제공되지 않는다.

## 11. 관련 문서

- [README.md](./README.md): 프로젝트 소개와 개발 실행
- [FUNCTIONAL_SPEC.md](./FUNCTIONAL_SPEC.md): 화면, 기능 요구사항, 데이터 매핑과 인수 기준
- [AGENTS.md](./AGENTS.md): 변경 승인, 소스 주석 및 프로젝트 개발 규칙
- [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/), [Expo 문서 인덱스](https://docs.expo.dev/llms.txt)
