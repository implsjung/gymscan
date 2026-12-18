이 프로젝트는 Expo / React Native 모바일 애플리케이션입니다. 모바일 우선 패턴, 성능, 크로스 플랫폼 호환성을 우선으로 고려하세요.

## 작업 절차 및 코드 스타일

- 소스 또는 설정을 변경하기 전에 기존 코드와 요구사항을 분석하고 변경 계획, 영향 범위 및 검증 방법을 공유하세요. 사용자의 승인을 받은 뒤 구현하세요. 이미 승인된 작업이나 사용자가 명시적으로 요청한 설치·문서 현행화는 추가 승인 없이 진행합니다.
- 구현 후 변경 코드를 검토하고 실제 검증 결과와 확인하지 못한 항목을 구분하여 보고하세요. 린트, 타입 검사, 관련 테스트 및 필요한 플랫폼 빌드 결과를 확인하세요.
- 모든 애플리케이션 소스의 역할과 핵심 함수, 예외 처리 및 데이터 흐름을 이해할 수 있도록 상세한 한국어 주석을 작성하세요. 주석은 `조회한다`, `반환한다`와 같이 비존댓말 문체로 통일합니다.
- 사용되지 않는 코드·의존성·템플릿 리소스를 제거할 때는 플랫폼별 참조 및 정상 진입 흐름을 먼저 확인하세요. 기존 사용자의 운동 기록과 저장 형식은 호환되는 방식으로 유지하세요.
- 기능 또는 구현 구조를 변경하면 `README.md`, `FUNCTIONAL_SPEC.md`, `HANDOFF.md` 중 관련 내용을 현행화하세요.

## Expo 변경 사항 주의 — 학습 데이터에 의존하지 마세요

Expo는 매 SDK 릴리스마다 호환성이 깨지는 변경(breaking change)을 포함합니다. 기존에 알고 있던 API가 이름 변경, 이동 또는 삭제되었을 수 있습니다. Expo, EAS 또는 React Native API를 다루는 코드를 작성하기 전에 반드시 다음을 따르세요:

1. `package.json`에서 `expo` 패키지의 메이저 버전을 확인합니다.
2. 해당 버전에 맞는 공식 문서를 확인합니다: `https://docs.expo.dev/versions/v<major>.0.0/`
3. 그 외 내용은 https://docs.expo.dev/llms.txt 를 확인하세요. 모든 Expo 문서의 인덱스이자 LLM이 자주 틀리는 오해를 바로잡는 안내서입니다. 링크를 따라 필요한 페이지를 직접 확인하고, 기억에만 의존해 답하지 마세요.

## 명령어

Bun 프로젝트(`bun.lock` 존재)라면 `npx` 대신 `bunx`를 사용하세요.

```bash
npx expo install <package>  # npm/yarn/pnpm/bun add 대신 항상 사용 — SDK 호환 버전을 자동 선택
npx expo start              # 개발 서버 시작
npx expo lint               # 린트 검사
npx tsc --noEmit            # 타입 체크
npx expo-doctor             # 의존성 및 설정 문제 진단
npx expo install --fix      # 호환되지 않는 패키지 버전 수정
```

작업을 완료하기 전에 반드시 린트(`expo lint`)와 타입 체크(`tsc --noEmit`)를 실행하세요.

현재 프로젝트는 npm 및 Expo SDK 58을 사용합니다. `npm test`는 OCR·Health Connect 매핑·운동 분석 테스트를 실행합니다. `tsconfig.json`에서 `noUnusedLocals`와 `noUnusedParameters` 검사를 활성화했으므로 미사용 선언을 남기지 마세요.

## 내비게이션 및 라우팅

- 모든 내비게이션에는 **Expo Router**를 사용합니다. 라우트는 `src/app/` 아래에 위치하며, 해당 디렉터리의 각 파일이 화면(screen)이 되고 `_layout.tsx` 파일이 내비게이터를 정의합니다. 라우트가 아닌 코드(컴포넌트, 훅, 유틸리티)는 `src/app/` 밖에 두세요.
- `Link`, `router`, `useLocalSearchParams`는 `expo-router`에서 임포트합니다.
- 공식 문서: https://docs.expo.dev/router/introduction.md

## EAS로 빌드하기

클라우드에서 앱을 빌드·서명·스토어 제출(`eas build`, `eas submit`)하고 OTA 업데이트(`eas update`)를 배포할 때는 EAS를 사용하세요. 로컬에 Xcode나 Android Studio가 없어도 됩니다. Bun 프로젝트에서는 `bunx eas-cli <command>`, 그 외에는 `npx eas-cli@latest <command>`로 실행하며, 문서 예시의 `eas`를 해당 명령으로 대체해 사용하세요.
공식 문서: https://docs.expo.dev/eas/index.md

## 규칙

- `ios/` 및 `android/` 디렉터리가 없다면 이는 자동 생성(Continuous Native Generation) 대상입니다. 직접 생성하거나 수동 편집하지 말고, 네이티브 동작은 `app.json`과 config plugin으로 설정하세요.
- 현재 `android/`는 로컬에서 생성된 CNG 디렉터리이며 Git에 포함하지 않습니다. `app.config.js`의 Windows CMake 3.31.6 설정을 유지하고, 네이티브 설정 변경에 따른 prebuild 전에 Gradle 및 IDE의 파일 잠금을 확인하세요.
- Expo Go에는 기본 번들 네이티브 모듈만 포함되어 있습니다. 네이티브 코드를 포함한 라이브러리를 추가한 뒤에는 로컬 개발 빌드(`npx expo run:ios|android`) 또는 `eas build --profile development`가 필요합니다.
- 서드파티 라이브러리보다 Expo 권장 모듈을 우선 사용하고, 의존성을 추가하기 전에 사용 가능한 스킬을 확인하세요. 공식 문서: https://docs.expo.dev/versions/latest/index.md
