/**
 * Expo 동적 앱 설정에서 빌드 환경에 따른 네이티브 옵션을 보완한다.
 * Windows 빌드는 프로젝트와 호환되는 CMake 버전을 지정하며 기존 app.json 플러그인 설정을 유지한다.
 */

const isWindows = process.platform === 'win32';

module.exports = ({ config }) => {
  const plugins = (config.plugins ?? []).map((plugin) => {
    if (Array.isArray(plugin) && plugin[0] === 'expo-build-properties') {
      return [
        plugin[0],
        {
          ...plugin[1],
          android: {
            ...plugin[1]?.android,
            ...(isWindows ? { cmakeVersion: '3.31.6' } : {}),
          },
        },
      ];
    }

    return plugin;
  });

  return { ...config, plugins };
};
