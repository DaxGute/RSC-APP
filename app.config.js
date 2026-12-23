/** Expo config — merges app.json; use this file for JS overrides (app.json is strict JSON). */
const appJson = require('./app.json');

const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON ?? appJson.expo.android?.googleServicesFile;

/**
 * Production and preview builds must not ship expo-dev-client.
 * That package pulls expo-dev-launcher, which depends on ML Kit barcode scanning.
 * Local `expo run:*` and EAS development builds keep the dev client.
 */
function isProductionBuild() {
  const profile = process.env.EAS_BUILD_PROFILE;
  return (
    process.env.RSC_PRODUCTION_BUILD === '1' ||
    profile === 'production' ||
    profile === 'preview'
  );
}

const DEV_CLIENT_PACKAGES = [
  'expo-dev-client',
  'expo-dev-launcher',
  'expo-dev-menu',
  'expo-dev-menu-interface',
];

function withoutDevClientPlugin(plugins) {
  return (plugins ?? []).filter((plugin) => {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    return name !== 'expo-dev-client';
  });
}

const productionBuild = isProductionBuild();

module.exports = {
  expo: {
    ...appJson.expo,
    android: {
      ...appJson.expo.android,
      googleServicesFile,
    },
    plugins: productionBuild
      ? withoutDevClientPlugin(appJson.expo.plugins)
      : appJson.expo.plugins,
    autolinking: productionBuild
      ? {
          ios: {
            exclude: DEV_CLIENT_PACKAGES,
          },
          android: {
            exclude: DEV_CLIENT_PACKAGES,
          },
        }
      : appJson.expo.autolinking,
  },
};
