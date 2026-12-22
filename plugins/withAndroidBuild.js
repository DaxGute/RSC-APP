const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withGradleProperties,
  withSettingsGradle,
} = require('@expo/config-plugins');

/**
 * Permissions this app does not use.
 * Location comes from Mapbox. Microphone and audio settings come from the
 * unused expo-av module. Draw-over-apps comes from expo-dev-client in local
 * development builds. Production Android excludes that package. Legacy
 * storage is unused. tools:node="remove" strips them from library merges too.
 * iOS drops the microphone usage string because expo-av is no longer a dependency.
 * Notification, vibrate, internet, and boot-completed stay.
 * Shortcut-badger permissions come from expo-notifications; this app never sets a badge.
 */
const BLOCKED_ANDROID_PERMISSIONS = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.READ_APP_BADGE',
  'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
  'com.sec.android.provider.badge.permission.READ',
  'com.sec.android.provider.badge.permission.WRITE',
  'com.htc.launcher.permission.READ_SETTINGS',
  'com.htc.launcher.permission.UPDATE_SHORTCUT',
  'com.sonyericsson.home.permission.BROADCAST_BADGE',
  'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
  'com.anddoes.launcher.permission.UPDATE_COUNT',
  'com.majeur.launcher.permission.UPDATE_BADGE',
  'com.huawei.android.launcher.permission.CHANGE_BADGE',
  'com.huawei.android.launcher.permission.READ_SETTINGS',
  'com.huawei.android.launcher.permission.WRITE_SETTINGS',
  'com.oppo.launcher.permission.READ_SETTINGS',
  'com.oppo.launcher.permission.WRITE_SETTINGS',
  'me.everything.badger.permission.BADGE_COUNT_READ',
  'me.everything.badger.permission.BADGE_COUNT_WRITE',
];

function intentHasScheme(intent, scheme) {
  const data = intent?.data ?? [];
  return data.some((item) => item.$?.['android:scheme'] === scheme);
}

/** Android 11+ hides mailto apps from Linking.canOpenURL unless the manifest queries them. */
function ensureMailtoQuery(manifest) {
  const queries = manifest.queries ?? [];
  const already = queries.some((query) =>
    (query.intent ?? []).some(
      (intent) =>
        intentHasScheme(intent, 'mailto') &&
        (intent.action ?? []).some((action) => action.$?.['android:name'] === 'android.intent.action.VIEW'),
    ),
  );
  if (!already) {
    queries.push({
      intent: [
        {
          action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
          data: [{ $: { 'android:scheme': 'mailto' } }],
        },
      ],
    });
  }
  manifest.queries = queries;
}

function isProductionAndroidBuild() {
  const profile = process.env.EAS_BUILD_PROFILE;
  return (
    process.env.RSC_PRODUCTION_BUILD === '1' ||
    profile === 'production' ||
    profile === 'preview'
  );
}

/** Production prebuild still sees expo-dev-client in node_modules, which adds exp+slug. */
function withProductionStripDevClientScheme(config) {
  if (!isProductionAndroidBuild()) return config;
  return withAndroidManifest(config, (exported) => {
    const application = exported.modResults.manifest.application?.[0];
    const activities = application?.activity ?? [];
    for (const activity of activities) {
      activity['intent-filter'] = (activity['intent-filter'] ?? []).filter((filter) => {
        const schemes = (filter.data ?? []).map((item) => item.$?.['android:scheme']);
        return !schemes.some((scheme) => typeof scheme === 'string' && scheme.startsWith('exp+'));
      });
    }
    return exported;
  });
}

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
    ensureMailtoQuery(manifest);
    return exported;
  });
}

/**
 * Enable FCM only when google-services.json is actually on disk.
 *
 * app.json points android.googleServicesFile at ./google-services.json. Expo's
 * prebuild then copies that file to android/app and adds the Google Services
 * Gradle plugin, which is what lets expo-notifications initialize Firebase
 * Messaging. The file is gitignored, so a checkout without it must still
 * prebuild: drop the path so the Google Services mods no-op. Do not add
 * Firebase Analytics or any other Firebase SDK. iOS is unchanged.
 */
function withOptionalGoogleServices(config) {
  config.android = config.android ?? {};
  const configured =
    process.env.GOOGLE_SERVICES_JSON ??
    config.android.googleServicesFile ??
    './google-services.json';
  const file = path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
  if (!fs.existsSync(file)) {
    delete config.android.googleServicesFile;
    return config;
  }

  const expectedPackage = config.android.package;
  const packages = readGoogleServicesPackages(file);
  if (expectedPackage && !packages.includes(expectedPackage)) {
    throw new Error(
      `google-services.json has no Android client for ${expectedPackage}. Found: ${packages.join(', ') || 'none'}.`,
    );
  }

  config.android.googleServicesFile = file;
  return config;
}

function readGoogleServicesPackages(file) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`google-services.json at ${file} is not valid JSON.`);
  }
  const clients = Array.isArray(parsed.client) ? parsed.client : [];
  return clients
    .map((client) => client?.client_info?.android_client_info?.package_name)
    .filter((name) => typeof name === 'string');
}

/**
 * Expo writes `apply plugin: com.google.gms.google-services` into the app
 * Gradle file, but that id is not on the app classpath under SDK 54.
 * Give the app module its own classpath when the plugin line is present.
 */
function withGoogleServicesAppClasspath(config) {
  return withAppBuildGradle(config, (exported) => {
    const contents = exported.modResults.contents;
    const pluginLine = "apply plugin: 'com.google.gms.google-services'";
    const classpathLine = "classpath 'com.google.gms:google-services:4.4.1'";
    if (!contents.includes(pluginLine) || contents.includes(classpathLine)) {
      return exported;
    }
    exported.modResults.contents = `buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        ${classpathLine}
    }
}

${contents}`;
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
 * Expo's Android autolinking exclude flag is broken in this SDK: Gradle joins
 * package names into one --exclude argument, so the CLI never matches them.
 * Autolinking reads exclude from package.json, so production Gradle writes the
 * Android exclude list for the whole build, then restores the original file.
 * Restoring immediately after settings evaluation is too early: later tasks such
 * as :expo:generatePackagesList would see the development package list again.
 * Local debug builds leave package.json unchanged and keep expo-dev-client.
 */
function withProductionAndroidAutolinking(config) {
  return withSettingsGradle(config, (exported) => {
    const marker = '// rsc-production-android-autolinking';
    if (exported.modResults.contents.includes(marker)) {
      let contents = exported.modResults.contents.replace(
        /if \(rscProductionAndroid\) \{\n  rscPackageJsonFile\.write\(rscOriginalPackageJson, "UTF-8"\)\n\}\n\n(?=rootProject\.name)/,
        '',
      );
      if (!contents.includes('gradle.buildFinished')) {
        contents = `${contents.trimEnd()}
gradle.buildFinished {
  if (rscProductionAndroid) {
    rscPackageJsonFile.write(rscOriginalPackageJson, "UTF-8")
  }
}
`;
      }
      exported.modResults.contents = contents;
      return exported;
    }

    const inject = `${marker}
def rscProductionAndroid = System.getenv("RSC_PRODUCTION_BUILD") == "1" || System.getenv("EAS_BUILD_PROFILE") == "production" || System.getenv("EAS_BUILD_PROFILE") == "preview"
def rscPackageJsonFile = new File(rootDir, "../package.json")
def rscOriginalPackageJson = rscPackageJsonFile.getText("UTF-8")
if (rscProductionAndroid) {
  def rscPatch = ["node", "-e", '''
    const fs = require("fs");
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    pkg.expo = pkg.expo || {};
    pkg.expo.autolinking = {
      android: {
        exclude: [
          "expo-dev-client",
          "expo-dev-launcher",
          "expo-dev-menu",
          "expo-dev-menu-interface",
        ],
      },
    };
    fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\\\\n");
  '''].execute(null, new File(rootDir, ".."))
  rscPatch.waitFor()
  if (rscPatch.exitValue() != 0) {
    rscPackageJsonFile.write(rscOriginalPackageJson, "UTF-8")
    throw new GradleException("Failed to exclude development-only Android packages: " + rscPatch.err.text)
  }
}

`;

    const restore = `
gradle.buildFinished {
  if (rscProductionAndroid) {
    rscPackageJsonFile.write(rscOriginalPackageJson, "UTF-8")
  }
}
`;

    let contents = exported.modResults.contents;
    if (!contents.includes('expoAutolinking.useExpoModules()')) {
      throw new Error('android/settings.gradle is missing expoAutolinking.useExpoModules().');
    }
    contents = contents.replace(
      'extensions.configure(com.facebook.react.ReactSettingsExtension)',
      `${inject}extensions.configure(com.facebook.react.ReactSettingsExtension)`,
    );
    contents = `${contents.trimEnd()}\n${restore}\n`;
    exported.modResults.contents = contents;
    return exported;
  });
}

/**
 * Cap Gradle heap and worker count for local machines, and ship ABIs the
 * emulator (x86_64) and a typical phone (arm64-v8a) can both install.
 */
function withAndroidBuild(config) {
  config = withOptionalGoogleServices(config);
  config = withGoogleServicesAppClasspath(config);
  config = withBlockedLocationPermissions(config);
  config = withProductionStripDevClientScheme(config);
  config = withProductionAndroidAutolinking(config);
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
