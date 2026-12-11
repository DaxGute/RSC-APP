const { withAndroidManifest, withGradleProperties } = require('@expo/config-plugins');

/** Mapbox declares these. The app never reads device location, matching the iOS plist note. */
const BLOCKED_ANDROID_PERMISSIONS = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
];

function withBlockedLocationPermissions(config) {
  return withAndroidManifest(config, (exported) => {
    const manifest = exported.modResults.manifest;
    manifest.$ = manifest.$ ?? {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const permissions = manifest['uses-permission'] ?? [];
    for (const name of BLOCKED_ANDROID_PERMISSIONS) {
      const existing = permissions.find((item) => item.$?.['android:name'] === name);
      if (existing) {
        existing.$['tools:node'] = 'remove';
      } else {
        permissions.push({
          $: {
            'android:name': name,
            'tools:node': 'remove',
          },
        });
      }
    }
    manifest['uses-permission'] = permissions;
    return exported;
  });
}

function setGradleProperty(modResults, key, value) {
  const existing = modResults.find((item) => item.type === 'property' && item.key === key);
  if (existing) {
    existing.value = value;
    return;
  }
  modResults.push({ type: 'property', key, value });
}

/**
 * Keep Gradle inside this machine's 16 GB RAM budget and ship ABIs the
 * emulator (x86_64) and a typical phone (arm64-v8a) can both install.
 */
function withAndroidBuild(config) {
  config = withBlockedLocationPermissions(config);
  return withGradleProperties(config, (exported) => {
    setGradleProperty(
      exported.modResults,
      'org.gradle.jvmargs',
      '-Xmx2048m -XX:MaxMetaspaceSize=512m -Dfile.encoding=UTF-8',
    );
    setGradleProperty(exported.modResults, 'org.gradle.workers.max', '2');
    setGradleProperty(exported.modResults, 'org.gradle.parallel', 'true');
    setGradleProperty(exported.modResults, 'reactNativeArchitectures', 'arm64-v8a,x86_64');
    return exported;
  });
}

module.exports = withAndroidBuild;
