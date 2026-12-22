/**
 * Keep expo-dev-client available for local Android development.
 * Production/preview Android builds set RSC_PRODUCTION_BUILD=1 or an EAS
 * production/preview profile so the launcher and its ML Kit dependency stay out.
 */
function isProductionAndroidBuild() {
  const profile = process.env.EAS_BUILD_PROFILE;
  return (
    process.env.RSC_PRODUCTION_BUILD === '1' ||
    profile === 'production' ||
    profile === 'preview'
  );
}

const excludedFromAndroid = {
  platforms: {
    android: null,
  },
};

module.exports = {
  dependencies: isProductionAndroidBuild()
    ? {
        'expo-dev-client': excludedFromAndroid,
        'expo-dev-launcher': excludedFromAndroid,
        'expo-dev-menu': excludedFromAndroid,
        'expo-dev-menu-interface': excludedFromAndroid,
      }
    : {},
};
