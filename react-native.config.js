/**
 * Keep expo-dev-client available for local development.
 * Production/preview builds set RSC_PRODUCTION_BUILD=1 or an EAS
 * production/preview profile so the launcher and its ML Kit dependency stay out.
 */
function isProductionBuild() {
  const profile = process.env.EAS_BUILD_PROFILE;
  return (
    process.env.RSC_PRODUCTION_BUILD === '1' ||
    profile === 'production' ||
    profile === 'preview'
  );
}

const excludedFromNative = {
  platforms: {
    ios: null,
    android: null,
  },
};

module.exports = {
  dependencies: isProductionBuild()
    ? {
        'expo-dev-client': excludedFromNative,
        'expo-dev-launcher': excludedFromNative,
        'expo-dev-menu': excludedFromNative,
        'expo-dev-menu-interface': excludedFromNative,
      }
    : {},
};
