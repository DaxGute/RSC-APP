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
  /** Percentile line under mean and peak. `percentile` is the share of samples at or below the value. */
  percentileCleanestDay: (percentile: number) => string;
  percentileCleanestMonth: (percentile: number) => string;
  percentileCleanestYear: (percentile: number) => string;
  /** Short AQI category names for the stat tag, index-aligned with EPA bands. */
  categoryTagLabels: AqiGraphCategoryLabels;
  dayLowestAround: (when: string) => string;
  monthMostSimilar: (month: string, year: number) => string;
  past30Days: string;
  past30Blurb: string;
  past30MostSimilar: (month: string, year: number) => string;
  pastYear: string;
  pastYearBlurb: string;
  yearWinterTypical: string;
  yearSummerUnusual: string;
  yearSummerUnusualIn: (year: number) => string;
  decadeLevel: string;
  selectMonth: string;
  selectYear: string;
  /** Full month names for sentences. Index 0 is January. */
  monthNames: readonly string[];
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
  noDecadeAverages: string;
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

const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_NAMES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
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
    percentileCleanestDay: (percentile) => `${percentile}% of days were this clean or cleaner`,
    percentileCleanestMonth: (percentile) => `${percentile}% of months were this clean or cleaner`,
    percentileCleanestYear: (percentile) => `${percentile}% of years were this clean or cleaner`,
    categoryTagLabels: ['Good', 'Moderate', 'Sensitive', 'Unhealthy', 'Very Unhealthy', 'Hazardous'],
    dayLowestAround: (when) => `For this week, the lowest is around ${when}.`,
    monthMostSimilar: (month, year) => `This month is most similar to ${month} ${year}.`,
    past30Days: 'Past 30 Days',
    past30Blurb: 'Daily average AQI for the past 30 days.',
    past30MostSimilar: (month, year) => `The past 30 days are most similar to ${month} ${year}.`,
    pastYear: 'Past Year',
    pastYearBlurb: 'Monthly average AQI for the past 365 days.',
    yearWinterTypical: 'Air quality is typically worse during winter months.',
    yearSummerUnusual: 'Unusually, air quality is worse during the summer this past year.',
    yearSummerUnusualIn: (year) => `Unusually, air quality was worse during the summer in ${year}.`,
    decadeLevel: 'Air quality in SSF has stayed roughly level over the past decade.',
    selectMonth: 'Month',
    selectYear: 'Year',
    monthNames: MONTH_NAMES_EN,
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
    noDecadeAverages: 'No decade averages yet.',
    previousYear: 'Previous Year',
    monthLabels: MONTH_LABELS_EN,
    ssfTrendsSectionLabel: 'SF Trends',
    ssfTrendsSectionTitle: 'SF Trends',
    ssfTrendsSectionSub:
      'Big picture AQI in San Francisco. Research produced by Stanford\'s Canon Pham.',
    pm25TrendSectionLabel: 'Section 4',
    pm25TrendSectionTitle: 'AQI over time (2016–2025)',
    pm25TrendSectionSub: 'Monthly average AQI, 2016–2025.',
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
    percentileCleanestDay: (percentile) => `${percentile}% de los días fueron igual de limpios o más`,
    percentileCleanestMonth: (percentile) => `${percentile}% de los meses fueron igual de limpios o más`,
    percentileCleanestYear: (percentile) => `${percentile}% de los años fueron igual de limpios o más`,
    categoryTagLabels: ['Bueno', 'Moderado', 'Sensibles', 'Insalubre', 'Muy insalubre', 'Peligroso'],
    dayLowestAround: (when) => `Esta semana, el nivel más bajo es alrededor de las ${when}.`,
    monthMostSimilar: (month, year) => `Este mes se parece más a ${month} de ${year}.`,
    past30Days: 'Últimos 30 días',
    past30Blurb: 'AQI diario promedio de los últimos 30 días.',
    past30MostSimilar: (month, year) => `Los últimos 30 días se parecen más a ${month} de ${year}.`,
    pastYear: 'Último año',
    pastYearBlurb: 'AQI mensual promedio de los últimos 365 días.',
    yearWinterTypical: 'La calidad del aire suele ser peor en los meses de invierno.',
    yearSummerUnusual: 'Inusualmente, la calidad del aire es peor en verano este último año.',
    yearSummerUnusualIn: (year) => `Inusualmente, la calidad del aire fue peor en el verano de ${year}.`,
    decadeLevel: 'La calidad del aire en SSF se ha mantenido bastante estable durante la última década.',
    selectMonth: 'Mes',
    selectYear: 'Año',
    monthNames: MONTH_NAMES_ES,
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
    noDecadeAverages: 'Aún no hay promedios de la década.',
    previousYear: 'Año anterior',
    monthLabels: MONTH_LABELS_ES,
    ssfTrendsSectionLabel: 'Tendencias de SF',
    ssfTrendsSectionTitle: 'Tendencias de SF',
    ssfTrendsSectionSub:
      'Panorama general del AQI en San Francisco. Investigación realizada por Canon Pham de Stanford.',
    pm25TrendSectionLabel: 'Sección 4',
    pm25TrendSectionTitle: 'AQI a lo largo del tiempo (2016–2025)',
    pm25TrendSectionSub: 'AQI promedio mensual, 2016–2025.',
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
