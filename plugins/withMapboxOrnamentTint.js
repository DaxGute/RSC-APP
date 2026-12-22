const { withDangerousMod } = require('@expo/config-plugins');
const { execFileSync } = require('child_process');
const path = require('path');

/** Re-apply the grey Mapbox info-button patch after prebuild refreshes native sources. */
function withMapboxOrnamentTint(config) {
  const patch = (exported) => {
    execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'patchMapboxOrnaments.js')], {
      stdio: 'inherit',
    });
    return exported;
  };
  config = withDangerousMod(config, ['ios', patch]);
  config = withDangerousMod(config, ['android', patch]);
  return config;
}

module.exports = withMapboxOrnamentTint;
