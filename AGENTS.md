이 프로젝트는 Expo / React Native 모바일 애플리케이션입니다. 모바일 우선 패턴, 성능, 크로스 플랫폼 호환성을 우선으로 고려하세요.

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

## 내비게이션 및 라우팅

- 모든 내비게이션에는 **Expo Router**를 사용합니다. 라우트는 `src/app/` 아래에 위치하며, 해당 디렉터리의 각 파일이 화면(screen)이 되고 `_layout.tsx` 파일이 내비게이터를 정의합니다. 라우트가 아닌 코드(컴포넌트, 훅, 유틸리티)는 `src/app/` 밖에 두세요.
- `Link`, `router`, `useLocalSearchParams`는 `expo-router`에서 임포트합니다.
- 공식 문서: https://docs.expo.dev/router/introduction.md

## EAS로 빌드하기

클라우드에서 앱을 빌드·서명·스토어 제출(`eas build`, `eas submit`)하고 OTA 업데이트(`eas update`)를 배포할 때는 EAS를 사용하세요. 로컬에 Xcode나 Android Studio가 없어도 됩니다. Bun 프로젝트에서는 `bunx eas-cli <command>`, 그 외에는 `npx eas-cli@latest <command>`로 실행하며, 문서 예시의 `eas`를 해당 명령으로 대체해 사용하세요.
공식 문서: https://docs.expo.dev/eas/index.md

## 규칙

- `ios/` 및 `android/` 디렉터리가 없다면 이는 자동 생성(Continuous Native Generation) 대상입니다. 직접 생성하거나 수동 편집하지 말고, 네이티브 동작은 `app.json`과 config plugin으로 설정하세요.
- Expo Go에는 기본 번들 네이티브 모듈만 포함되어 있습니다. 네이티브 코드를 포함한 라이브러리를 추가한 뒤에는 로컬 개발 빌드(`npx expo run:ios|android`) 또는 `eas build --profile development`가 필요합니다.
- 서드파티 라이브러리보다 Expo 권장 모듈을 우선 사용하고, 의존성을 추가하기 전에 사용 가능한 스킬을 확인하세요. 공식 문서: https://docs.expo.dev/versions/latest/index.md
