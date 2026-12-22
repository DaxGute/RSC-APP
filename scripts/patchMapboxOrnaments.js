/**
 * Tint the Mapbox attribution "i" button grey. @rnmapbox/maps does not expose
 * tintColor / iconColor, so this patches the native applyAttribution methods.
 * Safe to run more than once.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const GREY_HEX = '#64748B';

const IOS_FILE = path.join(
  ROOT,
  'node_modules/@rnmapbox/maps/ios/RNMBX/RNMBXMapView.swift',
);
const ANDROID_FILE = path.join(
  ROOT,
  'node_modules/@rnmapbox/maps/android/src/main/java/com/rnmapbox/rnmbx/components/mapview/RNMBXMapView.kt',
);

const IOS_NEEDLE = `    if let options = attributionOptions {
      mapView.ornaments.options.attributionButton.position = options.position
      mapView.ornaments.options.attributionButton.margins = options.margins
    }
  }`;

const IOS_PATCH = `    if let options = attributionOptions {
      mapView.ornaments.options.attributionButton.position = options.position
      mapView.ornaments.options.attributionButton.margins = options.margins
    }
    mapView.ornaments.options.attributionButton.tintColor = UIColor(
      red: 100.0 / 255.0, green: 116.0 / 255.0, blue: 139.0 / 255.0, alpha: 1.0
    )
    // Mapbox draws the info glyph at the bottom of a 44pt view; center it on the chrome row.
    if let infoButton = mapView.ornaments.attributionButton.subviews.compactMap({ $0 as? UIButton }).first {
      infoButton.contentVerticalAlignment = .center
    }
    mapView.ornaments.attributionButton.transform = .identity
  }`;

const ANDROID_NEEDLE = `        mapView.attribution.updateSettings {
            updateOrnament("attribution", mAttributionSettings, this.toGenericOrnamentSettings())
        }`;

const ANDROID_PATCH = `        mapView.attribution.updateSettings {
            updateOrnament("attribution", mAttributionSettings, this.toGenericOrnamentSettings())
            iconColor = android.graphics.Color.parseColor("${GREY_HEX}")
        }`;

function patchFile(filePath, needle, patch, alreadyPatched, previousPatches) {
  if (!fs.existsSync(filePath)) {
    console.warn(`patchMapboxOrnaments: missing ${filePath}`);
    return;
  }
  let contents = fs.readFileSync(filePath, 'utf8');
  if (contents.includes(alreadyPatched)) return;
  for (const previousPatch of previousPatches) {
    if (contents.includes(previousPatch)) {
      contents = contents.replace(previousPatch, needle);
      break;
    }
  }
  if (!contents.includes(needle)) {
    throw new Error(`patchMapboxOrnaments: could not find insertion point in ${filePath}`);
  }
  fs.writeFileSync(filePath, contents.replace(needle, patch));
}

const IOS_TINT_ONLY = `    if let options = attributionOptions {
      mapView.ornaments.options.attributionButton.position = options.position
      mapView.ornaments.options.attributionButton.margins = options.margins
    }
    mapView.ornaments.options.attributionButton.tintColor = UIColor(
      red: 100.0 / 255.0, green: 116.0 / 255.0, blue: 139.0 / 255.0, alpha: 1.0
    )
  }`;

const IOS_TINT_AND_LIFT = `    if let options = attributionOptions {
      mapView.ornaments.options.attributionButton.position = options.position
      mapView.ornaments.options.attributionButton.margins = options.margins
    }
    mapView.ornaments.options.attributionButton.tintColor = UIColor(
      red: 100.0 / 255.0, green: 116.0 / 255.0, blue: 139.0 / 255.0, alpha: 1.0
    )
    // The 44pt info ornament draws its glyph low; lift it onto the logo row.
    mapView.ornaments.attributionButton.transform = CGAffineTransform(translationX: 0, y: -74)
  }`;

patchFile(
  IOS_FILE,
  IOS_NEEDLE,
  IOS_PATCH,
  'infoButton.contentVerticalAlignment = .center',
  [IOS_TINT_AND_LIFT, IOS_TINT_ONLY],
);
patchFile(
  ANDROID_FILE,
  ANDROID_NEEDLE,
  ANDROID_PATCH,
  `iconColor = android.graphics.Color.parseColor("${GREY_HEX}")`,
  [],
);
