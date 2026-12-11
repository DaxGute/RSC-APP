const { withGradleProperties } = require('@expo/config-plugins');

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
