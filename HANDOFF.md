# GymScan 프로젝트 작업 요약 (에이전트 인수인계)

작성일: 2026-12-16

## 1. 프로젝트 개요
- **목표**: 런닝머신, 천국의 계단(스텝밀), 실내 사이클 등 헬스장 유산소 기구의 계기판(특히 **7세그먼트/도트 매트릭스 LED 창**)을 촬영해 운동 기록을 자동 추출·저장하는 Expo(React Native) 앱.
- **현재 스택**: Expo SDK `~58.1.3`, React Native `0.88.2`, Expo Router, TypeScript, `expo-camera`, `expo-image-manipulator`, `expo-image-picker`, `expo-sqlite`, `@react-native-ml-kit/text-recognition`.

## 2. 완료된 구현 내역

### 설정 및 의존성
- `package.json`: `expo-camera`, `expo-sqlite`, `expo-image-manipulator`, `expo-image-picker`, `@react-native-ml-kit/text-recognition`, `eslint`, `eslint-config-expo` 설치 완료.
- `app.json`: `expo-camera`, `expo-image-picker`, `expo-sqlite` 플러그인 및 `android.permission.CAMERA` 권한 설정 완료.
- `expo-env.d.ts`, `tsconfig.json`: Expo 타입 선언 추가 및 `src/**/__tests__/**`를 `tsc` 대상에서 제외.

### 타입 및 데이터 저장소
- `src/types/workout.ts`
  - `EquipmentType`: `'treadmill' | 'stair_climber' | 'cycle' | 'elliptical' | 'rower' | 'other'`
  - `MetricFieldKey`: `durationSeconds`, `distanceKm`, `caloriesKcal`, `speedKmh`, `inclinePercent`, `floors`, `steps`, `spm`, `rpm`, `level`, `watts`, `heartRateBpm`
  - `FieldExtractionSource`: `'unit' | 'label_proximity' | 'led_inferred'`
- `src/db/workout-repository.native.ts` & `src/db/workout-repository.ts`
  - 네이티브(`expo-sqlite`, DB명 `gymscan_workouts.db`, 테이블 `workout_sessions`) 및 웹 메모리 폴백 구현.
  - `createWorkoutSession`, `listWorkoutSessions(limit, offset)`, `getWorkoutSessionById`, `updateWorkoutSession`, `deleteWorkoutSession`, `markWorkoutSessionHealthSynced`.
  - `health_connect_record_id`, `health_synced_at` 컬럼 자동 마이그레이션(`ensureHealthSyncColumns`) 포함.

### LED 특화 OCR 및 파서 파이프라인
1. **ROI 크롭 & 리사이즈**:
   - `src/ocr/roi-math.ts`: `DEFAULT_DASHBOARD_ROI` (`x: 0.06, y: 0.24, width: 0.88, height: 0.44`) 및 `cover` 스케일링 기준 픽셀 크롭 좌표 계산(`computeImageCropRect`).
   - `src/ocr/image-preprocessor.native.ts` / `image-preprocessor.ts`: ROI 크롭 후 가로 최대 `1600px` 리사이즈(`manipulateAsync`).
2. **온디바이스 OCR**:
   - `src/ocr/recognize-image.native.ts` / `recognize-image.ts`: ML Kit `LATIN` + `KOREAN` 동시 실행.
   - `src/ocr/mlkit-adapter.ts`: `adaptMlKitResultToOcrBlocks`, `mergeOcrScriptBlocks` (겹치는 영역은 한글 포함 텍스트 우선, 그 외 라틴 유지).
3. **LED 후처리 & 좌표 기반 파서 (`src/ocr/workout-parser.ts`)**:
   - `mergeAdjacentLedTokens`: 같은 행에서 끊겨 인식된 7세그먼트 숫자/기호 조각(`"35"` + `":"` + `"2O"` → `"35:2O"`, `"5"` + `"."` + `"42"` → `"5.42"`) 병합.
   - `normalizeLedNumberToken`: 값 후보에 한해 LED 오인식 보정(`O/D/Q→0`, `I/l/|→1`, `Z→2`, `S/$→5`, `G/b→6`, `B→8`, `g/q→9`, `;→:`, `,→.`).
   - `inferLedValue`: 콜론/소수점 누락 복원(`3520`→`35:20`, `542`→`5.42`, `85`→`8.5`) 및 `led_inferred` + `lowConfidenceFields` 표시.
   - `extractByLabelProximity`: 글로벌 최저 점수 순 그리디 매칭으로 인접 컬럼 오매칭 방지.
   - `inferEquipmentType`: `FLOORS`/`STEPS`/`SPM`/`천국의 계단` 등 기반 기구 자동 판별.

### UI 화면 및 컴포넌트
- `src/components/WorkoutCamera.tsx`: ROI 가이드 오버레이, 기본 플래시 OFF + 수동 조명 토글, `1x`/`1.5x`/`2x` 줌 프리셋, `onMountError` 처리, 갤러리 불러오기, 직접 입력 전환.
- `src/components/WorkoutReviewForm.tsx`: 크롭 이미지 미리보기, 기구 선택, 기구별 주요 지표 우선 정렬, `확인 필요` / `LED 보정` 배지 표시(수정 시 확인 완료 자동 해제), 운동 일시(`exercisedAt`) 편집, 메모, OCR 원문 디버그 토글.
- `src/app/index.tsx`: 메인 화면(촬영 진입, 직접 입력, 런닝머신 LED/천국의 계단 샘플 테스트, 저장된 기록 목록·수정·삭제).

## 3. 알려진 제약 사항
- `@react-native-ml-kit/text-recognition` 브리지는 텍스트와 좌표만 반환하고 블록별 `confidence` 점수는 제공하지 않으므로, 실제 촬영에서는 LED 추론(`led_inferred`) 및 누락된 핵심 항목이 검토 대상으로 표시됩니다.
- 현재 촬영/크롭 이미지 URI는 임시 캐시 경로를 저장하므로, 장기 보존이 필요하면 앱 문서 디렉터리 복사 및 삭제 시 파일 정리를 추가해야 합니다.

## 4. 검증 상태 (최종 수정 후 통과)
- `npm test` (`node --test src/ocr/__tests__/workout-parser.test.ts`) → 3개 테스트 스위트, 10개 테스트 모두 통과.
- `npx tsc --noEmit` → 종료 코드 0 (오류 없음).
- `npx expo lint` → 종료 코드 0 (오류/경고 없음).

## 5. 다음 에이전트를 위한 후속 작업 제안
1. **실기기 개발 빌드 테스트**:
   - `@react-native-ml-kit/text-recognition`은 Expo Go 미지원이므로 개발 빌드(`npx expo run:android` / `npx expo run:ios` 또는 `npx eas-cli@latest build --profile development`)에서 실제 헬스장 LED 계기판 사진으로 OCR 정확도 검증.
2. **LED 인식 고도화 (필요 시)**:
   - 실기기 테스트 중 특정 기구(예: 매트릭스/라이프피트니스/디랙스/천국의 계단 브랜드별 계기판)에서 오인식이 발생하면 `src/ocr/workout-parser.ts`의 `LABEL_PATTERNS` 및 `src/ocr/__tests__/workout-parser.test.ts`에 실제 OCR 원문 케이스 추가.
   - LED 반사/플리커 대응을 위한 멀티 샷 또는 대비/이진화 전처리(네이티브 모듈 또는 skia 등) 검토.
3. **추가 UI/기능**:
   - `src/app/explore.tsx`에 운동 통계(주간 시간/칼로리/층수 합계) 또는 Health Connect 연동 UI 추가.
   - 앨범 이미지 선택 시에도 사용자가 크롭 영역을 조절하거나 회전할 수 있는 UX 보완 및 촬영 이미지 영구 저장소 복사.
