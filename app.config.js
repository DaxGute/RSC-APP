/** Expo config — merges app.json; use this file for JS overrides (app.json is strict JSON). */
const appJson = require('./app.json');

const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON ?? appJson.expo.android?.googleServicesFile;

module.exports = {
  expo: {
    ...appJson.expo,
    android: {
      ...appJson.expo.android,
      googleServicesFile,
    },
  },
};
