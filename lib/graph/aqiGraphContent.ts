/**
 * AQI Graph tab: localized strings for rolling averages, calendar, and yearly PM2.5 sections.
 * Consumed by `AqiGraphScreen` and related graph components.
 */

import type { AppLanguage } from '../../contexts/appLanguage';
import type { IndustryImpactBarId } from './ssfTrendsData';

/** Localized labels for the six EPA AQI category bands (index 0–5). */
export type AqiGraphCategoryLabels = readonly string[];

/** All user-facing copy keys for the AQI trends screen. */
export type AqiGraphCopy = {
  title: string;
  pageSubtitle: string;
  /** Quiet label above the carousel title. */
  eyebrow: string;
  rangeDay: string;
  rangeMonth: string;
  rangeYear: string;
  rangeDecade: string;
  previousRange: string;
  nextRange: string;
  /** Section label above mean, peak, and the takeaway. */
  insightsTitle: string;
  /** Legend heading: bar color is the shared PM2.5 / AQI category. */
  legendTitle: string;
  statMean: (value: number) => string;
  statPeak: (value: number) => string;
  statPm25: (value: number) => string;
  statMeanPct: (value: number, percentile: number) => string;
  statPeakPct: (value: number, percentile: number) => string;
  /** Shown under mean/peak when a percentile is present. */
  percentileHintDay: string;
  percentileHintMonth: string;
  percentileHintYear: string;
  dayLowestAround: (when: string) => string;
  dayAvoidBetween: (start: string, end: string) => string;
  dayAvoidAround: (when: string) => string;
  trendMonthUp: string;
  trendMonthDown: string;
  trendMonthFlat: string;
  trendYearUp: string;
  trendYearDown: string;
  trendYearFlat: string;
  trendDecadeUp: string;
  trendDecadeDown: string;
  trendDecadeFlat: string;
  previousMonthBlurb: (month: string, year: number) => string;
  /** Singular unit for each range, index-aligned with day, month, year, decade. */
  rangeUnitSingular: readonly [string, string, string, string];
  rangeUnitPlural: readonly [string, string, string, string];
  rollingSectionLabel: string;
  rollingSectionTitle: string;
  rollingSectionSub: string;
  loadingSensorHistory: string;
  noRollingAverages: string;
  peakAvgShort: string;
  peakAvgWithValue: (value: number) => string;
  calendarSectionLabel: string;
  calendarSectionTitle: string;
  calendarSectionSub: string;
  noDailyAveragesMonth: string;
  categoryLabels: AqiGraphCategoryLabels;
  daySingular: string;
  daysPlural: string;
  yearlySectionLabel: string;
  yearlySectionTitle: string;
  yearlySectionSub: (year: number) => string;
  loadingDailyPm25: string;
  noDailyPm25: string;
  previousYear: string;
  monthLabels: readonly string[];
  ssfTrendsSectionLabel: string;
  ssfTrendsSectionTitle: string;
  ssfTrendsSectionSub: string;
  pm25TrendSectionLabel: string;
  pm25TrendSectionTitle: string;
  pm25TrendSectionSub: string;
  pm25TrendLegend: string;
  /** Short Y-axis labels for EPA AQI categories (index-aligned with AQI_CATEGORY_BANDS). */
  aqiCategoryAxisLabels: AqiGraphCategoryLabels;
  industrySectionLabel: string;
  industrySectionTitle: string;
  industrySectionSub: string;
  industryBarLabels: Record<IndustryImpactBarId, string>;
  industryLegend: string;
};

const MONTH_LABELS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_LABELS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

/** English and Spanish strings for the AQI Graph tab. */
export const aqiGraphCopy: Record<AppLanguage, AqiGraphCopy> = {
  en: {
    title: 'AQI trends',
    pageSubtitle:
      'Rolling averages, daily calendar colors, and monthly PM2.5 from SSF + San Bruno sensors.',
    eyebrow: 'Air quality',
    rangeDay: 'Day',
    rangeMonth: 'Month',
    rangeYear: 'Year',
    rangeDecade: 'Decade',
    previousRange: 'Previous range',
    nextRange: 'Next range',
    insightsTitle: 'Insights',
    legendTitle: 'PM2.5 and AQI',
    statMean: (value) => `Mean ${value}`,
    statPeak: (value) => `Peak ${value}`,
    statPm25: (value) => `PM2.5 ${value} µg/m³`,
    statMeanPct: (value, percentile) => `Mean ${value} · ${percentile}%`,
    statPeakPct: (value, percentile) => `Peak ${value} · ${percentile}%`,
    percentileHintDay: 'of days this clean or cleaner',
    percentileHintMonth: 'of months this clean or cleaner',
    percentileHintYear: 'of years this clean or cleaner',
    dayLowestAround: (when) => `AQI is lowest around ${when}.`,
    dayAvoidBetween: (start, end) => `Avoid outdoors between ${start} and ${end}.`,
    dayAvoidAround: (when) => `Avoid outdoors around ${when}.`,
    trendMonthUp: 'AQI rose through the month.',
    trendMonthDown: 'AQI fell through the month.',
    trendMonthFlat: 'AQI held steady through the month.',
    trendYearUp: 'AQI rose through the year.',
    trendYearDown: 'AQI fell through the year.',
    trendYearFlat: 'AQI held steady through the year.',
    trendDecadeUp: 'AQI rose across the decade.',
    trendDecadeDown: 'AQI fell across the decade.',
    trendDecadeFlat: 'AQI held steady across the decade.',
    previousMonthBlurb: (month, year) => `Daily average AQI for ${month} ${year}.`,
    rangeUnitSingular: ['hour', 'day', 'month', 'year'],
    rangeUnitPlural: ['hours', 'days', 'months', 'years'],
    rollingSectionLabel: 'Section 1',
    rollingSectionTitle: 'Rolling 7-day average',
    rollingSectionSub: 'Mean AQI at each hour across the last 7 days.',
    loadingSensorHistory: 'Loading sensor history…',
    noRollingAverages: 'No 7-day averages yet.',
    peakAvgShort: 'Peak Avg',
    peakAvgWithValue: (value) => `Peak Avg ${value}`,
    calendarSectionLabel: 'Section 2',
    calendarSectionTitle: 'AQI calendar',
    calendarSectionSub: 'Daily colors from recorded sensor averages',
    noDailyAveragesMonth: 'No daily averages recorded this month.',
    categoryLabels: [
      'Good',
      'Moderate',
      'Unhealthy for Sensitive Groups',
      'Unhealthy',
      'Very Unhealthy',
      'Hazardous',
    ],
    daySingular: 'day',
    daysPlural: 'days',
    yearlySectionLabel: 'Section 3',
    yearlySectionTitle: 'Yearly PM2.5 average by month',
    yearlySectionSub: (year) => `Monthly average AQI for ${year}.`,
    loadingDailyPm25: 'Loading daily PM2.5…',
    noDailyPm25: 'No daily PM2.5 averages yet.',
    previousYear: 'Previous Year',
    monthLabels: MONTH_LABELS_EN,
    ssfTrendsSectionLabel: 'SF Trends',
    ssfTrendsSectionTitle: 'SF Trends',
    ssfTrendsSectionSub:
      'Big picture AQI in San Francisco. Research produced by Stanford\'s Canon Pham.',
    pm25TrendSectionLabel: 'Section 4',
    pm25TrendSectionTitle: 'AQI over time (2016–2025)',
    pm25TrendSectionSub:
      'Monthly average AQI, 2016–2025. Spikes track major wildfire smoke.',
    pm25TrendLegend: 'Monthly avg AQI — EPA',
    aqiCategoryAxisLabels: ['Good', 'Moderate', 'USG', 'Unhealthy', 'Very Unh.', 'Hazardous'],
    industrySectionLabel: 'Section 5',
    industrySectionTitle: 'Impact of industry activity on local air quality',
    industrySectionSub:
      'Each bar shows the predicted change in average AQI for a one-unit increase in workforce size. Growth in these industries is associated with slight AQI increases. Data from DATA USA specific to San Francisco and San Bruno (taken from 2013–2024).',
    industryBarLabels: {
      wasteManagement: 'Waste Mgmt',
      construction: 'Construction',
      healthcare: 'Healthcare',
      manufacturing: 'Manufacturing',
      transportation: 'Transport',
    },
    industryLegend: 'Impact on average AQI',
  },
  es: {
    title: 'Tendencias del AQI',
    pageSubtitle:
      'Promedios móviles, colores del calendario diario y PM2.5 mensual de los sensores de SSF + San Bruno.',
    eyebrow: 'Calidad del aire',
    rangeDay: 'Día',
    rangeMonth: 'Mes',
    rangeYear: 'Año',
    rangeDecade: 'Década',
    previousRange: 'Rango anterior',
    nextRange: 'Rango siguiente',
    insightsTitle: 'Perspectivas',
    legendTitle: 'PM2.5 y AQI',
    statMean: (value) => `Media ${value}`,
    statPeak: (value) => `Máximo ${value}`,
    statPm25: (value) => `PM2.5 ${value} µg/m³`,
    statMeanPct: (value, percentile) => `Media ${value} · ${percentile}%`,
    statPeakPct: (value, percentile) => `Máximo ${value} · ${percentile}%`,
    percentileHintDay: 'de los días así de limpios o más',
    percentileHintMonth: 'de los meses así de limpios o más',
    percentileHintYear: 'de los años así de limpios o más',
    dayLowestAround: (when) => `El AQI es más bajo alrededor de las ${when}.`,
    dayAvoidBetween: (start, end) => `Evita estar al aire libre entre las ${start} y las ${end}.`,
    dayAvoidAround: (when) => `Evita estar al aire libre alrededor de las ${when}.`,
    trendMonthUp: 'El AQI subió durante el mes.',
    trendMonthDown: 'El AQI bajó durante el mes.',
    trendMonthFlat: 'El AQI se mantuvo estable durante el mes.',
    trendYearUp: 'El AQI subió durante el año.',
    trendYearDown: 'El AQI bajó durante el año.',
    trendYearFlat: 'El AQI se mantuvo estable durante el año.',
    trendDecadeUp: 'El AQI subió a lo largo de la década.',
    trendDecadeDown: 'El AQI bajó a lo largo de la década.',
    trendDecadeFlat: 'El AQI se mantuvo estable a lo largo de la década.',
    previousMonthBlurb: (month, year) => `AQI diario promedio de ${month} de ${year}.`,
    rangeUnitSingular: ['hora', 'día', 'mes', 'año'],
    rangeUnitPlural: ['horas', 'días', 'meses', 'años'],
    rollingSectionLabel: 'Sección 1',
    rollingSectionTitle: 'Promedio móvil de 7 días',
    rollingSectionSub: 'AQI medio de cada hora en los últimos 7 días.',
    loadingSensorHistory: 'Cargando historial de sensores…',
    noRollingAverages: 'Aún no hay promedios de 7 días.',
    peakAvgShort: 'Prom. máx',
    peakAvgWithValue: (value) => `Prom. máx ${value}`,
    calendarSectionLabel: 'Sección 2',
    calendarSectionTitle: 'Calendario de AQI',
    calendarSectionSub: 'Colores diarios según los promedios registrados de los sensores',
    noDailyAveragesMonth: 'No hay promedios diarios registrados este mes.',
    categoryLabels: [
      'Bueno',
      'Moderado',
      'Insalubre para grupos sensibles',
      'Insalubre',
      'Muy insalubre',
      'Peligroso',
    ],
    daySingular: 'día',
    daysPlural: 'días',
    yearlySectionLabel: 'Sección 3',
    yearlySectionTitle: 'Promedio anual de PM2.5 por mes',
    yearlySectionSub: (year) => `AQI mensual promedio de ${year}.`,
    loadingDailyPm25: 'Cargando PM2.5 diario…',
    noDailyPm25: 'Aún no hay promedios diarios de PM2.5.',
    previousYear: 'Año anterior',
    monthLabels: MONTH_LABELS_ES,
    ssfTrendsSectionLabel: 'Tendencias de SF',
    ssfTrendsSectionTitle: 'Tendencias de SF',
    ssfTrendsSectionSub:
      'Panorama general del AQI en San Francisco. Investigación realizada por Canon Pham de Stanford.',
    pm25TrendSectionLabel: 'Sección 4',
    pm25TrendSectionTitle: 'AQI a lo largo del tiempo (2016–2025)',
    pm25TrendSectionSub:
      'AQI promedio mensual, 2016–2025. Los picos siguen al humo de incendios.',
    pm25TrendLegend: 'AQI promedio mensual — EPA',
    aqiCategoryAxisLabels: ['Bueno', 'Moderado', 'Sensibles', 'Insalubre', 'Muy Ins.', 'Peligroso'],
    industrySectionLabel: 'Sección 5',
    industrySectionTitle: 'Impacto de la actividad industrial en la calidad del aire local',
    industrySectionSub:
      'Cada barra muestra el cambio previsto del AQI promedio por un aumento de una unidad en el tamaño de la fuerza laboral. El crecimiento en estas industrias se asocia con ligeros aumentos del AQI. Datos de DATA USA específicos de San Francisco y San Bruno (tomados de 2013–2024).',
    industryBarLabels: {
      wasteManagement: 'Residuos',
      construction: 'Construcción',
      healthcare: 'Salud',
      manufacturing: 'Manufactura',
      transportation: 'Transporte',
    },
    industryLegend: 'Impacto en el AQI promedio',
  },
};
