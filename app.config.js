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
