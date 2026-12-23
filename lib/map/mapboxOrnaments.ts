/**
 * Mapbox logo and attribution ornaments sit on the same top row as Alert and language.
 * Native logo art is 85×21; the info button view is 44×44 with a smaller visible glyph.
 * iOS Mapbox already insets ornament margins by the safe area, so top is the 8pt gap only.
 * Keep the hidden compass off the top-right corner so the info button's top margin is used.
 */
import { Platform } from 'react-native';

import {
  GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT,
  GLOBAL_LANGUAGE_SWITCH_PILL_WIDTH,
  GLOBAL_LANGUAGE_SWITCH_TOP_GAP,
} from '../../components/shell/GlobalLanguageSwitch';

/** Gap matching Alert / language side inset. */
export const MAP_CHROME_SIDE_INSET = 8;
/** Gap between neighboring top-row controls. */
export const MAP_CHROME_GAP = 6;
/** Default Mapbox wordmark size on iOS. */
export const MAPBOX_LOGO_HEIGHT = 21;
/** Native Mapbox info ornament hit view. The visible glyph is centered in this on iOS. */
export const MAPBOX_INFO_VIEW_HEIGHT = 44;
/** Extra right inset so the 22pt info glyph clears the language pill. */
export const MAPBOX_INFO_LANGUAGE_GAP = 10;

/** Top of the Alert / language row, in Mapbox ornament coordinates. */
export function mapChromeTop(safeAreaTop: number): number {
  if (Platform.OS === 'ios') return GLOBAL_LANGUAGE_SWITCH_TOP_GAP;
  return safeAreaTop + GLOBAL_LANGUAGE_SWITCH_TOP_GAP;
}

/** Vertically center a native ornament on the 36pt top-row pills. */
export function ornamentTopAlignedWithChrome(chromeTop: number, ornamentHeight: number): number {
  return chromeTop + (GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT - ornamentHeight) / 2;
}

/** Logo sits just right of Alert, or at the left inset when Alert is hidden. */
export function mapLogoPosition(chromeTop: number, logoLeft: number): { top: number; left: number } {
  return {
    top: ornamentTopAlignedWithChrome(chromeTop, MAPBOX_LOGO_HEIGHT),
    left: logoLeft,
  };
}

/** Info button sits immediately left of the language toggle. */
export function mapAttributionPosition(chromeTop: number): { top: number; right: number } {
  return {
    top: ornamentTopAlignedWithChrome(
      chromeTop,
      Platform.OS === 'ios' ? MAPBOX_INFO_VIEW_HEIGHT : MAPBOX_LOGO_HEIGHT,
    ),
    right:
      MAP_CHROME_SIDE_INSET +
      GLOBAL_LANGUAGE_SWITCH_PILL_WIDTH +
      MAP_CHROME_GAP +
      MAPBOX_INFO_LANGUAGE_GAP,
  };
}

/** Left edge of the logo when the Alert pill is showing. */
export function logoLeftAfterAlert(alertWidth: number): number {
  return MAP_CHROME_SIDE_INSET + alertWidth + MAP_CHROME_GAP;
}
