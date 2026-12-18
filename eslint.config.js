/**
 * Expo SDK에 맞는 ESLint 기본 규칙과 생성 산출물 제외 경로를 정의한다.
 * 애플리케이션 소스의 정적 분석에 사용한다.
 */

// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
]);
