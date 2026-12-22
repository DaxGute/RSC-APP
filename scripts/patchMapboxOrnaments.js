/**
 * Tint the Mapbox attribution "i" button grey. @rnmapbox/maps does not expose
 * tintColor / iconColor, so this patches the native applyAttribution methods.
 * Android also needs fractional ornament margins and a style-load reapply so
 * logo/info positions match the iOS top chrome.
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

const ANDROID_STYLE_NEEDLE = `        applyLocalizeLabels()
        style.setProjection(Projection(mProjection))
    }`;

const ANDROID_STYLE_PATCH = `        applyLocalizeLabels()
        style.setProjection(Projection(mProjection))
        // Mapbox can restore default ornament corners when the style finishes loading.
        applyLogo()
        applyAttribution()
        applyCompass()
        applyScaleBar()
    }`;

const ANDROID_MARGIN_NEEDLE = `    if (posAndMargins
            .hasKey("bottom")) {
        margins.putInt("y", posAndMargins.getInt("bottom"))
        position = position or bottom_mask
    } else {
        if (posAndMargins.hasKey("top")) {
            margins.putInt("y", posAndMargins.getInt("top"))
        }
    }

    if (posAndMargins.hasKey("left")) {
        margins.putInt("x", posAndMargins.getInt("left"))
    } else {
        if (posAndMargins.hasKey("right")) {
            position = position or right_mask
            margins.putInt("x", posAndMargins.getInt("right"))
        }
    }`;

const ANDROID_MARGIN_PATCH = `    if (posAndMargins
            .hasKey("bottom") && !posAndMargins.isNull("bottom")) {
        margins.putDouble("y", posAndMargins.getDouble("bottom"))
        position = position or bottom_mask
    } else {
        if (posAndMargins.hasKey("top") && !posAndMargins.isNull("top")) {
            margins.putDouble("y", posAndMargins.getDouble("top"))
        }
    }

    if (posAndMargins.hasKey("left") && !posAndMargins.isNull("left")) {
        margins.putDouble("x", posAndMargins.getDouble("left"))
    } else {
        if (posAndMargins.hasKey("right") && !posAndMargins.isNull("right")) {
            position = position or right_mask
            margins.putDouble("x", posAndMargins.getDouble("right"))
        }
    }`;

const ANDROID_RELAYOUT_NEEDLE = `        if (mapView.width == 0 && mapView.height == 0) {
            return
        }`;

const ANDROID_RELAYOUT_PATCH = `        if (mapView.width == 0 || mapView.height == 0) {
            // Yoga can apply ornament props before the map has a size; retry after layout.
            if (width > 0 && height > 0) {
                mapView.post {
                    if (mapView.width > 0 && mapView.height > 0) {
                        workaroundToRelayoutChildOfMapView()
                    }
                }
            }
            return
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

const ANDROID_MARGIN_PUTDOUBLE_GETINT = `    if (posAndMargins
            .hasKey("bottom")) {
        margins.putDouble("y", posAndMargins.getInt("bottom").toDouble())
        position = position or bottom_mask
    } else {
        if (posAndMargins.hasKey("top")) {
            margins.putDouble("y", posAndMargins.getInt("top").toDouble())
        }
    }

    if (posAndMargins.hasKey("left")) {
        margins.putDouble("x", posAndMargins.getInt("left").toDouble())
    } else {
        if (posAndMargins.hasKey("right")) {
            position = position or right_mask
            margins.putDouble("x", posAndMargins.getInt("right").toDouble())
        }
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
patchFile(
  ANDROID_FILE,
  ANDROID_STYLE_NEEDLE,
  ANDROID_STYLE_PATCH,
  'Mapbox can restore default ornament corners when the style finishes loading.',
  [],
);
patchFile(
  ANDROID_FILE,
  ANDROID_MARGIN_NEEDLE,
  ANDROID_MARGIN_PATCH,
  'margins.putDouble("y", posAndMargins.getDouble("top"))',
  [ANDROID_MARGIN_PUTDOUBLE_GETINT],
);
patchFile(
  ANDROID_FILE,
  ANDROID_RELAYOUT_NEEDLE,
  ANDROID_RELAYOUT_PATCH,
  'Yoga can apply ornament props before the map has a size; retry after layout.',
  [],
);
