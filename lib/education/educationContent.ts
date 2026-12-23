/**
 * Education tab: localized copy, theme tokens, HRAPIE-2 estimates, and YouTube helpers
 * (`EducationHubScreen`, `AqiHealthExplorer`).
 */

import type { AppLanguage } from '../../contexts/appLanguage';
import {
  AQI_CATEGORY_BANDS,
  aqiCategoryBinIndex,
  formatAqiIndexRange,
  pm25CategoryBinIndex,
} from '../shell/airQualityBreakpoints';
import { dateKeyFromIsoPacific } from '../shell/pacificTime';

/** Shared visual tokens for the Education tab tutorial flow. */
export const educationTheme = {
  screenBackground: '#f1f5f9',
  cardBackground: '#ffffff',
  cardBorderColor: '#e2e8f0',
  cardRadius: 12,
  cardPadding: 14,
  sectionGap: 12,
  titleColor: '#0f172a',
  bodyColor: '#475569',
  mutedColor: '#64748b',
  accentColor: '#0f172a',
  innerSurface: '#f8fafc',
  citationAccentColor: '#2563eb',
  healthImpactColor: '#dc2626',
  protectionImpactColor: '#15803d',
  subduedCaptionColor: '#94a3b8',
  shadow: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
} as const;

/** Shared bordered card shell for Education and Graph tab hero/section cards. */
export const educationHubCardStyle = {
  backgroundColor: educationTheme.cardBackground,
  borderRadius: educationTheme.cardRadius,
  borderWidth: 1,
  borderColor: educationTheme.cardBorderColor,
  padding: educationTheme.cardPadding,
  ...educationTheme.shadow,
} as const;

/** Must match ios.bundleIdentifier / android package for YouTube embed referrer policy. */
export const YOUTUBE_EMBED_ORIGIN = 'https://com.rscapp.metric';

/** Page inset the Section 3 track cancels so the bar sits on the screen edge. */
export const EDUCATION_PAGE_PADDING_H = 22;

/** Annual-mean PM2.5 window for the Section 3 slider (µg/m³). 0 is the top of the track. */
export const EDUCATION_HEALTH_EXPLORER_PM25_MIN = 0;
export const EDUCATION_HEALTH_EXPLORER_PM25_MAX = 50;

/**
 * Annual mean PM2.5 (µg/m³) for cities shown beside the Section 3 slider.
 * U.S. figures are 2024 EPA weighted annual means (highest monitor in the city).
 * Other cities are 2024 IQAir annual averages.
 */
export const ANNUAL_PM25_CITIES = [
  { id: 'honolulu', pm25: 4.2 },
  { id: 'losAngeles', pm25: 11.2 },
  { id: 'mexicoCity', pm25: 19.5 },
  { id: 'beijing', pm25: 30.9 },
  { id: 'cairo', pm25: 39.9 },
  { id: 'hanoi', pm25: 45.4 },
] as const;

export type AnnualPm25CityId = (typeof ANNUAL_PM25_CITIES)[number]['id'];

/**
 * Mean of daily mean PM2.5 over the latest 365 days in the sensor record.
 * Days are averaged first so a busier sensor does not outweigh the others.
 */
export function annualMeanPm25FromDailyRows(
  rows: Array<{ time: string | null; pm25: number | null }>,
): number | null {
  const byDay = new Map<string, { total: number; count: number }>();
  for (const row of rows) {
    const pm25 = Number(row.pm25);
    if (row.time == null || !Number.isFinite(pm25) || pm25 < 0) continue;
    const day = dateKeyFromIsoPacific(row.time);
    if (!day) continue;
    const current = byDay.get(day) ?? { total: 0, count: 0 };
    current.total += pm25;
    current.count += 1;
    byDay.set(day, current);
  }
  const days = Array.from(byDay.entries())
    .filter(([, value]) => value.count > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-365);
  if (days.length === 0) return null;
  const mean = days.reduce((sum, [, value]) => sum + value.total / value.count, 0) / days.length;
  return Math.round(mean * 10) / 10;
}

/** Opens on the HRAPIE-2 per-+10 µg/m³ reference concentration. */
export const EDUCATION_HEALTH_EXPLORER_DEFAULT_PM25 = 10;

/**
 * Higher-confidence PM2.5 relative risks per +10 µg/m³ recommended by WHO HRAPIE-2.
 * `ciLo` / `ciHi` are the 95% confidence interval on that relative risk.
 */
export const HRAPIE2_PM25_OUTCOMES = [
  { id: 'childhoodAsthma', rrPer10: 1.34, ciLo: 1.1, ciHi: 1.63 },
  { id: 'hypertension', rrPer10: 1.17, ciLo: 1.05, ciHi: 1.3 },
  { id: 'lungCancer', rrPer10: 1.16, ciLo: 1.1, ciHi: 1.23 },
  { id: 'heartAttack', rrPer10: 1.13, ciLo: 1.05, ciHi: 1.22 },
  { id: 'naturalMortality', rrPer10: 1.1, ciLo: 1.06, ciHi: 1.13 },
] as const;

export type HrapieOutcomeId = (typeof HRAPIE2_PM25_OUTCOMES)[number]['id'];

/**
 * Excess risk at an annual mean PM2.5, scaled from an HRAPIE-2 relative risk per +10 µg/m³.
 * A relative risk of 1.34 is +34% at 10 µg/m³ and changes in proportion to the concentration.
 */
export function hrapieExcessPercent(rrPer10: number, pm25UgM3: number): number {
  if (!Number.isFinite(pm25UgM3) || pm25UgM3 <= 0) return 0;
  if (!Number.isFinite(rrPer10)) return 0;
  return (rrPer10 - 1) * (pm25UgM3 / 10) * 100;
}

/** Signed percentage for health-impact rows (always two decimal places). */
export function formatHealthImpactPct(n: number): string {
  return n >= 0 ? `+${n.toFixed(2)}%` : `${n.toFixed(2)}%`;
}

/** Confidence-interval range for display, e.g. "10.00–63.00%". */
export function formatHealthImpactCiPct(lo: number, hi: number): string {
  return `${lo.toFixed(2)}–${hi.toFixed(2)}%`;
}

/** Privacy policy linked from the Education tab footer. */
export const EDUCATION_PRIVACY_POLICY_URL =
  'https://github.com/DaxGute/RSC-APP/blob/main/PRIVACY.md';

/** Feedback email opened from the Education tab footer. */
export const EDUCATION_FEEDBACK_EMAIL = 'daxton@stanford.edu';

/** Screen-reader description of the Section 1 source illustration. */
export const pmSourceIllustrationA11y: Record<AppLanguage, string> = {
  en: 'A factory, a Toyota Celica, and a wildfire. Smoke rises from each, gathers into a cloud, and fades.',
  es: 'Una fábrica, un Toyota Celica y un incendio forestal. El humo sale de cada uno, se junta en una nube y se disipa.',
};

export function buildEducationFeedbackMailto(language: AppLanguage = 'en'): string {
  const subject = encodeURIComponent(
    language === 'es' ? 'Comentarios sobre Rise South City' : 'Rise South City Feedback',
  );
  const body = encodeURIComponent(
    language === 'es'
      ? 'Hola,\n\nTengo comentarios sobre la app Rise South City:\n\n[Escribe tus comentarios aquí]\n\n'
      : 'Hi,\n\nI have feedback about the Rise South City app:\n\n[Your feedback here]\n\n',
  );
  return `mailto:${EDUCATION_FEEDBACK_EMAIL}?subject=${subject}&body=${body}`;
}

/** Display range for an EPA band index (0–5), e.g. "0–50". */
function educationAqiRange(bandIndex: number): string {
  const band = AQI_CATEGORY_BANDS[bandIndex];
  return band ? formatAqiIndexRange(band) : '';
}

/** YouTube item shown in Section 4 (language-specific `videoId` / title). */
export type EducationVideoItem = {
  videoId: string;
  title: string;
};

/** Stable id for each EPA AQI band card in Section 2. */
export type EducationAqiLevelId =
  | 'good'
  | 'moderate'
  | 'usg'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous';

/** One expandable AQI category: colors, range, advice bullets, and action chips. */
export type EducationAqiLevel = {
  id: EducationAqiLevelId;
  label: string;
  range: string;
  leftColor: string;
  barFg: string;
  advice: string[];
  actions: string[];
};

/** Localized EPA category label for a given AQI (matches Section 2 `aqiLevels` order). */
export function educationAqiCategoryLabel(aqi: number, language: AppLanguage): string {
  const levels = educationCopy[language].aqiLevels;
  const idx = aqiCategoryBinIndex(aqi);
  return levels[idx]?.label ?? levels[0]?.label ?? '';
}

/** Localized EPA category label for a PM2.5 concentration (same Section 2 order). */
export function educationPm25CategoryLabel(pm25UgM3: number, language: AppLanguage): string {
  const levels = educationCopy[language].aqiLevels;
  const idx = pm25CategoryBinIndex(pm25UgM3);
  return levels[idx]?.label ?? levels[0]?.label ?? '';
}

/** Strings for the Section 3 slider and HRAPIE-2 annual-impact column. */
export type EducationHealthExplorerCopy = {
  outcomeLabels: Record<HrapieOutcomeId, string>;
  cityLabels: Record<AnnualPm25CityId, string>;
  ssfLabel: string;
  hrapieTitle: string;
  hrapieBody: string;
  unitLabel: string;
};

/** Full Education tab copy tree for one locale. */
export type EducationCopy = {
  pageTitle: string;
  pageSubtitle: string;
  pmSectionLabel: string;
  pmTitle: string;
  pmBody: string[];
  aqiSectionLabel: string;
  aqiSectionTitle: string;
  aqiSectionSubtitle: string;
  aqiLevels: EducationAqiLevel[];
  sensitiveGroupsTitle: string;
  sensitiveGroups: string[];
  healthSectionLabel: string;
  healthSectionTitle: string;
  healthSectionSubtitle: string;
  healthExplorer: EducationHealthExplorerCopy;
  videoSectionLabel: string;
  videoSectionTitle: string;
  videoSectionSubtitle: string;
  videoTapHint: string;
  videoCloseLabel: string;
  videos: EducationVideoItem[];
  footerPrivacyLabel: string;
  footerFeedbackLabel: string;
  footerCopyright: string;
  footerFeedbackFallbackTitle: string;
  footerFeedbackFallbackMessage: string;
  footerFeedbackCopyButton: string;
  footerFeedbackOkButton: string;
};

/** English and Spanish Education tab content. */
export const educationCopy: Record<AppLanguage, EducationCopy> = {
  en: {
    pageTitle: 'Education',
    pageSubtitle:
      'Air quality guidance, health tips, and practical home tutorials to reduce pollution indoors.',
    pmSectionLabel: 'Section 1',
    pmTitle: 'About PM2.5',
    pmBody: [
      'PM2.5 are fine particles small enough to travel deep into the lungs and sometimes into the bloodstream. Common sources include wildfire smoke, traffic emissions, industry, and burning fuels.',
      'Even short-term exposure can worsen asthma and heart symptoms. Long-term exposure is linked to higher risk of respiratory and cardiovascular disease.',
    ],
    aqiSectionLabel: 'Section 2',
    aqiSectionTitle: 'AQI health guide',
    aqiSectionSubtitle: 'Tap a category to see health guidance and recommended actions for each level.',
    aqiLevels: [
      {
        id: 'good',
        label: 'Good',
        range: educationAqiRange(0),
        leftColor: '#00e400',
        barFg: '#0f172a',
        advice: [
          'Air quality is satisfactory and health risk is minimal.',
          'No special precautions are needed for most people.',
          'Ideal conditions for outdoor activities and exercise.',
        ],
        actions: ['Enjoy outdoor activities', 'Keep windows open', 'Use bike/walk routes'],
      },
      {
        id: 'moderate',
        label: 'Moderate',
        range: educationAqiRange(1),
        leftColor: '#ffdb00',
        barFg: '#0f172a',
        advice: [
          'Air quality is acceptable for most people.',
          'Very sensitive people may notice minor irritation with prolonged exposure.',
          'Most people can continue normal outdoor activity.',
        ],
        actions: ['Take breaks if sensitive', 'Watch for symptoms', 'Limit heavy exertion if needed'],
      },
      {
        id: 'usg',
        label: 'Unhealthy for Sensitive Groups',
        range: educationAqiRange(2),
        leftColor: '#ff7e00',
        barFg: '#0f172a',
        advice: [
          'Sensitive groups are at greater risk from prolonged exposure.',
          'People with asthma/COPD or heart disease may respond to symptoms sooner.',
          'Older adults and children should reduce prolonged outdoor exertion.',
        ],
        actions: ['Reduce prolonged exertion', 'Carry inhalers', 'Choose lower-traffic routes'],
      },
      {
        id: 'unhealthy',
        label: 'Unhealthy',
        range: educationAqiRange(3),
        leftColor: '#ff0000',
        barFg: '#ffffff',
        advice: [
          'Everyone can begin to experience health effects.',
          'Sensitive groups may feel effects earlier and more intensely.',
          'Extended outdoor activity may worsen breathing and cardiovascular symptoms.',
        ],
        actions: ['Limit time outdoors', 'Use well-fitted masks', 'Run indoor air filtration'],
      },
      {
        id: 'very_unhealthy',
        label: 'Very Unhealthy',
        range: educationAqiRange(4),
        leftColor: '#8f3f97',
        barFg: '#ffffff',
        advice: [
          'Health alert: risk is high for the entire population.',
          'Avoid prolonged or heavy outdoor activity.',
          'Children, older adults, and people with medical conditions should stay indoors.',
        ],
        actions: ['Stay indoors', 'Seal windows', 'Use HEPA filters'],
      },
      {
        id: 'hazardous',
        label: 'Hazardous',
        range: educationAqiRange(5),
        leftColor: '#7e0023',
        barFg: '#ffffff',
        advice: [
          'Emergency conditions. Serious health impacts are likely.',
          'Avoid all outdoor exertion and remain indoors when possible.',
          'Follow local public health guidance and emergency alerts.',
        ],
        actions: ['Avoid outdoor exposure', 'Use clean air shelters', 'Follow emergency guidance'],
      },
    ],
    sensitiveGroupsTitle: 'Who counts as a sensitive group?',
    sensitiveGroups: [
      'People with asthma, COPD, respiratory or other breathing conditions',
      'People with heart disease or those over 65 years old',
      'Children and teens, because lungs are still developing',
      'Pregnant people',
      'People who work or exercise heavily outdoors',
    ],
    healthSectionLabel: 'Section 3',
    healthSectionTitle: 'Annual Health Impact',
    healthSectionSubtitle:
      'From the WHO HRAPIE-2 study. These figures are the effect of the average PM2.5 over a year.',
    healthExplorer: {
      outcomeLabels: {
        childhoodAsthma: 'Childhood Asthma Incidence',
        hypertension: 'Hypertension Incidence',
        lungCancer: 'Lung Cancer Incidence',
        heartAttack: 'Heart Attack Incidence',
        naturalMortality: 'Natural-cause Mortality',
      },
      cityLabels: {
        honolulu: 'Honolulu',
        losAngeles: 'Los Angeles',
        mexicoCity: 'Mexico City',
        beijing: 'Beijing',
        cairo: 'Cairo',
        hanoi: 'Hanoi',
      },
      ssfLabel: 'SSF',
      hrapieTitle: 'About HRAPIE-2',
      hrapieBody:
        'HRAPIE-2 (Health risks of air pollution in Europe) is the World Health Organization’s updated guidance on how long-term air pollution changes disease and mortality risk. Each percentage applies its higher-confidence estimate for an extra 10 µg/m³ of PM2.5 to the annual average on the slider. The lighter range under each figure is the 95% confidence interval.',
      unitLabel: 'µg/m³',
    },
    videoSectionLabel: 'Section 4',
    videoSectionTitle: 'Indoor Air Care',
    videoSectionSubtitle:
      'Watch quick how-to videos for improving indoor air quality and reducing outdoor pollution indoors.',
    videoTapHint: 'Tap to play',
    videoCloseLabel: 'Close',
    videos: [
      { videoId: 'G4q7uainSxk', title: 'DIY Home Air Filter' },
      { videoId: 'uWorSY9C7ZQ', title: 'Home Door Sweeper' },
    ],
    footerPrivacyLabel: 'Privacy',
    footerFeedbackLabel: 'Feedback',
    footerCopyright: 'Rise South City 2026 ©',
    footerFeedbackFallbackTitle: 'Send feedback',
    footerFeedbackFallbackMessage:
      'Unable to open email on this device. Send feedback to {email}.',
    footerFeedbackCopyButton: 'Share email',
    footerFeedbackOkButton: 'OK',
  },
  es: {
    pageTitle: 'Educación',
    pageSubtitle:
      'Guía de calidad del aire, salud y tutoriales prácticos para reducir la contaminación dentro del hogar.',
    pmSectionLabel: 'Sección 1',
    pmTitle: 'Sobre PM2.5',
    pmBody: [
      'PM2.5 son partículas finas lo bastante pequeñas como para llegar profundo a los pulmones y, a veces, al torrente sanguíneo. Las fuentes comunes incluyen humo de incendios, emisiones del tráfico, la industria y la quema de combustibles.',
      'Incluso la exposición a corto plazo puede empeorar los síntomas de asma y del corazón. La exposición prolongada se asocia con mayor riesgo de enfermedades respiratorias y cardiovasculares.',
    ],
    aqiSectionLabel: 'Sección 2',
    aqiSectionTitle: 'Guía de salud según AQI',
    aqiSectionSubtitle:
      'Toca una categoría para ver orientación de salud y acciones recomendadas en cada nivel.',
    aqiLevels: [
      {
        id: 'good',
        label: 'Bueno',
        range: educationAqiRange(0),
        leftColor: '#00e400',
        barFg: '#0f172a',
        advice: [
          'La calidad del aire es satisfactoria y el riesgo para la salud es mínimo.',
          'La mayoría de las personas no necesita precauciones especiales.',
          'Condiciones ideales para actividades y ejercicio al aire libre.',
        ],
        actions: ['Disfruta actividades al aire libre', 'Mantén ventanas abiertas', 'Usa rutas en bici o a pie'],
      },
      {
        id: 'moderate',
        label: 'Moderado',
        range: educationAqiRange(1),
        leftColor: '#ffdb00',
        barFg: '#0f172a',
        advice: [
          'La calidad del aire es aceptable para la mayoría.',
          'Personas muy sensibles pueden notar irritación leve con exposición prolongada.',
          'La mayoría puede seguir con actividad normal al aire libre.',
        ],
        actions: ['Haz pausas si eres sensible', 'Vigila los síntomas', 'Limita el esfuerzo intenso si hace falta'],
      },
      {
        id: 'usg',
        label: 'Insalubre para grupos sensibles',
        range: educationAqiRange(2),
        leftColor: '#ff7e00',
        barFg: '#0f172a',
        advice: [
          'Los grupos sensibles tienen mayor riesgo con exposición prolongada.',
          'Personas con asma/EPOC o enfermedad cardíaca pueden notar síntomas antes.',
          'Adultos mayores y niños deben reducir el esfuerzo prolongado al aire libre.',
        ],
        actions: ['Reduce el esfuerzo prolongado', 'Lleva inhaladores', 'Elige rutas con menos tráfico'],
      },
      {
        id: 'unhealthy',
        label: 'Insalubre',
        range: educationAqiRange(3),
        leftColor: '#ff0000',
        barFg: '#ffffff',
        advice: [
          'Todos pueden empezar a notar efectos en la salud.',
          'Los grupos sensibles pueden sentirlos antes y con más intensidad.',
          'La actividad prolongada al aire libre puede empeorar síntomas respiratorios y cardiovasculares.',
        ],
        actions: [
          'Limita el tiempo al aire libre',
          'Usa mascarillas bien ajustadas',
          'Usa filtración de aire interior',
        ],
      },
      {
        id: 'very_unhealthy',
        label: 'Muy insalubre',
        range: educationAqiRange(4),
        leftColor: '#8f3f97',
        barFg: '#ffffff',
        advice: [
          'Alerta de salud: el riesgo es alto para toda la población.',
          'Evita actividad prolongada o intensa al aire libre.',
          'Niños, adultos mayores y personas con condiciones médicas deben permanecer en interiores.',
        ],
        actions: ['Permanece en interiores', 'Sella ventanas', 'Usa filtros HEPA'],
      },
      {
        id: 'hazardous',
        label: 'Peligroso',
        range: educationAqiRange(5),
        leftColor: '#7e0023',
        barFg: '#ffffff',
        advice: [
          'Condiciones de emergencia. Es probable un impacto grave en la salud.',
          'Evita todo esfuerzo al aire libre y permanece en interiores cuando sea posible.',
          'Sigue la orientación de salud pública y alertas de emergencia locales.',
        ],
        actions: [
          'Evita la exposición al aire libre',
          'Usa refugios de aire limpio',
          'Sigue la orientación de emergencia',
        ],
      },
    ],
    sensitiveGroupsTitle: '¿Quién se considera grupo sensible?',
    sensitiveGroups: [
      'Personas con asma, EPOC, afecciones respiratorias u otras condiciones respiratorias',
      'Personas con enfermedad cardíaca o mayores de 65 años',
      'Niños y adolescentes, porque los pulmones aún se están desarrollando',
      'Personas embarazadas',
      'Personas que trabajan o hacen ejercicio intenso al aire libre',
    ],
    healthSectionLabel: 'Sección 3',
    healthSectionTitle: 'Impacto anual en la salud',
    healthSectionSubtitle:
      'Del estudio HRAPIE-2 de la OMS. Estas cifras son el efecto del promedio de PM2.5 a lo largo de un año.',
    healthExplorer: {
      outcomeLabels: {
        childhoodAsthma: 'Incidencia de asma infantil',
        hypertension: 'Incidencia de hipertensión',
        lungCancer: 'Incidencia de cáncer de pulmón',
        heartAttack: 'Incidencia de infarto',
        naturalMortality: 'Mortalidad por causas naturales',
      },
      cityLabels: {
        honolulu: 'Honolulu',
        losAngeles: 'Los Ángeles',
        mexicoCity: 'Ciudad de México',
        beijing: 'Pekín',
        cairo: 'El Cairo',
        hanoi: 'Hanói',
      },
      ssfLabel: 'SSF',
      hrapieTitle: 'Sobre HRAPIE-2',
      hrapieBody:
        'HRAPIE-2 (Riesgos de la contaminación del aire para la salud en Europa) es la guía actualizada de la Organización Mundial de la Salud sobre cómo la contaminación del aire a largo plazo cambia el riesgo de enfermedad y muerte. Cada porcentaje aplica su estimación de mayor confianza para 10 µg/m³ adicionales de PM2.5 al promedio anual del control. El rango más claro bajo cada cifra es el intervalo de confianza del 95%.',
      unitLabel: 'µg/m³',
    },
    videoSectionLabel: 'Sección 4',
    videoSectionTitle: 'Cuidado del aire interior',
    videoSectionSubtitle:
      'Mira videos rápidos sobre cómo mejorar la calidad del aire interior y reducir la contaminación que entra al hogar.',
    videoTapHint: 'Toca para reproducir',
    videoCloseLabel: 'Cerrar',
    videos: [
      { videoId: '6VwHEfYrEqU', title: 'Filtro de Aire Casero' },
      { videoId: 'EDu464pi1h8', title: 'Burlete Para Puertas' },
    ],
    footerPrivacyLabel: 'Privacidad',
    footerFeedbackLabel: 'Comentarios',
    footerCopyright: 'Rise South City 2026 ©',
    footerFeedbackFallbackTitle: 'Enviar comentarios',
    footerFeedbackFallbackMessage:
      'No se pudo abrir el correo en este dispositivo. Envía tus comentarios a {email}.',
    footerFeedbackCopyButton: 'Compartir correo',
    footerFeedbackOkButton: 'Aceptar',
  },
};

/** Medium-quality YouTube preview image for video list tiles. */
export function youtubeThumbnailUri(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

/**
 * Full-page iframe markup for the Education video modal.
 * `autoplay=1` plus a play command so playback starts when the WebView mounts
 * (`mediaPlaybackRequiresUserAction` is disabled on that WebView).
 */
export function buildYouTubeEmbedHtml(videoId: string): string {
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    autoplay: '1',
    enablejsapi: '1',
    origin: YOUTUBE_EMBED_ORIGIN,
  });
  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; background: #000; overflow: hidden; }
    iframe {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
  </style>
</head>
<body>
  <iframe
    id="player"
    src="${embedUrl}"
    title="YouTube video player"
    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
    allowfullscreen
    referrerpolicy="strict-origin-when-cross-origin"
  ></iframe>
  <script>
    (function () {
      var iframe = document.getElementById('player');
      function send(payload) {
        if (!iframe || !iframe.contentWindow) return;
        iframe.contentWindow.postMessage(JSON.stringify(payload), '*');
      }
      function listen() {
        send({ event: 'listening', id: 'player', channel: 'widget' });
      }
      function play() {
        send({ event: 'command', func: 'playVideo', args: [], id: 'player', channel: 'widget' });
      }
      window.addEventListener('message', function (event) {
        var data = event.data;
        if (typeof data === 'string') {
          try { data = JSON.parse(data); } catch (e) { return; }
        }
        if (!data || data.event !== 'onReady') return;
        play();
      });
      iframe.addEventListener('load', function () {
        listen();
        play();
        setTimeout(listen, 300);
        setTimeout(play, 600);
      });
    })();
  </script>
</body>
</html>`;
}
