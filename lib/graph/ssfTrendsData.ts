/**
 * Static Social Determinants model coefficients for SSF + San Bruno trends charts.
 * Sourced from FINAL RSC Social Determinants.html (industry impact bar chart).
 * PM2.5 monthly trend aggregated from EPA daily mean concentrations (2016–2025).
 */

export const INDUSTRY_IMPACT_BAR_IDS = [
  'wasteManagement',
  'construction',
  'healthcare',
  'manufacturing',
  'transportation',
] as const;

export type IndustryImpactBarId = (typeof INDUSTRY_IMPACT_BAR_IDS)[number];

export type SsfTrendsBar = {
  id: IndustryImpactBarId;
  /** Model coefficient: unit change in feature → change in average AQI. */
  impact: number;
};

/**
 * Industry workforce / earnings growth impact on average AQI.
 * Omits Mining & Oil and Other (zero / excluded from the product chart).
 */
export const INDUSTRY_IMPACT_BARS: readonly SsfTrendsBar[] = [
  { id: 'wasteManagement', impact: 0.0074 },
  { id: 'construction', impact: 0.0053 },
  { id: 'healthcare', impact: 0.0079 },
  { id: 'manufacturing', impact: 0.0117 },
  { id: 'transportation', impact: 0.0066 },
];

/** Light sky-blue fill matching the Social Determinants industry chart. */
export const INDUSTRY_IMPACT_BAR_COLOR = '#7dd3fc';

/** Stroke color for the long-term monthly EPA AQI trend line. */
export const PM25_TREND_LINE_COLOR = '#0284c7';

export type Pm25MonthlyPoint = {
  year: number;
  /** Calendar month 1–12. */
  month: number;
  /** Mean daily PM2.5 (µg/m³) for the month; negative sensor values clamped to 0. */
  avgPm25: number;
  /** Mean daily AQI for the month. */
  avgAqi: number;
};

/**
 * Monthly average PM2.5 / AQI for South San Francisco area, 2016–2025.
 * Aggregated from daily EPA monitor readings.
 */
export const PM25_MONTHLY_TREND: readonly Pm25MonthlyPoint[] = [
  { year: 2016, month: 1, avgPm25: 9.37, avgAqi: 45.1 },
  { year: 2016, month: 2, avgPm25: 9.81, avgAqi: 47.6 },
  { year: 2016, month: 3, avgPm25: 5.94, avgAqi: 32.7 },
  { year: 2016, month: 4, avgPm25: 9.0, avgAqi: 47.4 },
  { year: 2016, month: 5, avgPm25: 8.48, avgAqi: 42.3 },
  { year: 2016, month: 6, avgPm25: 6.54, avgAqi: 34.2 },
  { year: 2016, month: 7, avgPm25: 4.71, avgAqi: 25.3 },
  { year: 2016, month: 8, avgPm25: 4.99, avgAqi: 27.4 },
  { year: 2016, month: 9, avgPm25: 8.65, avgAqi: 44.0 },
  { year: 2016, month: 10, avgPm25: 4.71, avgAqi: 26.3 },
  { year: 2016, month: 11, avgPm25: 10.6, avgAqi: 51.1 },
  { year: 2016, month: 12, avgPm25: 9.41, avgAqi: 44.9 },
  { year: 2017, month: 1, avgPm25: 8.12, avgAqi: 37.1 },
  { year: 2017, month: 2, avgPm25: 6.06, avgAqi: 30.8 },
  { year: 2017, month: 3, avgPm25: 6.72, avgAqi: 36.2 },
  { year: 2017, month: 4, avgPm25: 6.5, avgAqi: 34.5 },
  { year: 2017, month: 5, avgPm25: 7.8, avgAqi: 39.0 },
  { year: 2017, month: 6, avgPm25: 8.0, avgAqi: 39.7 },
  { year: 2017, month: 7, avgPm25: 7.69, avgAqi: 39.5 },
  { year: 2017, month: 8, avgPm25: 8.55, avgAqi: 43.4 },
  { year: 2017, month: 9, avgPm25: 14.26, avgAqi: 57.4 },
  { year: 2017, month: 10, avgPm25: 16.37, avgAqi: 60.8 },
  { year: 2017, month: 11, avgPm25: 9.2, avgAqi: 44.3 },
  { year: 2017, month: 12, avgPm25: 17.55, avgAqi: 64.8 },
  { year: 2018, month: 1, avgPm25: 14.02, avgAqi: 57.2 },
  { year: 2018, month: 2, avgPm25: 10.46, avgAqi: 49.6 },
  { year: 2018, month: 3, avgPm25: 6.64, avgAqi: 34.8 },
  { year: 2018, month: 4, avgPm25: 6.9, avgAqi: 35.7 },
  { year: 2018, month: 5, avgPm25: 3.97, avgAqi: 21.1 },
  { year: 2018, month: 6, avgPm25: 7.03, avgAqi: 35.9 },
  { year: 2018, month: 7, avgPm25: 6.75, avgAqi: 36.5 },
  { year: 2018, month: 8, avgPm25: 12.03, avgAqi: 51.1 },
  { year: 2018, month: 9, avgPm25: 10.51, avgAqi: 49.6 },
  { year: 2018, month: 10, avgPm25: 8.31, avgAqi: 41.6 },
  { year: 2018, month: 11, avgPm25: 43.29, avgAqi: 99.9 },
  { year: 2018, month: 12, avgPm25: 9.95, avgAqi: 45.9 },
  { year: 2019, month: 1, avgPm25: 9.81, avgAqi: 45.1 },
  { year: 2019, month: 2, avgPm25: 4.76, avgAqi: 26.4 },
  { year: 2019, month: 3, avgPm25: 5.89, avgAqi: 32.2 },
  { year: 2019, month: 4, avgPm25: 8.44, avgAqi: 40.6 },
  { year: 2019, month: 5, avgPm25: 6.55, avgAqi: 34.8 },
  { year: 2019, month: 6, avgPm25: 8.76, avgAqi: 43.8 },
  { year: 2019, month: 7, avgPm25: 7.53, avgAqi: 39.9 },
  { year: 2019, month: 8, avgPm25: 6.83, avgAqi: 35.6 },
  { year: 2019, month: 9, avgPm25: 6.41, avgAqi: 34.2 },
  { year: 2019, month: 10, avgPm25: 9.37, avgAqi: 46.6 },
  { year: 2019, month: 11, avgPm25: 10.99, avgAqi: 51.1 },
  { year: 2019, month: 12, avgPm25: 6.5, avgAqi: 34.6 },
  { year: 2020, month: 1, avgPm25: 7.38, avgAqi: 39.0 },
  { year: 2020, month: 2, avgPm25: 9.67, avgAqi: 47.5 },
  { year: 2020, month: 3, avgPm25: 5.28, avgAqi: 28.1 },
  { year: 2020, month: 4, avgPm25: 5.84, avgAqi: 31.3 },
  { year: 2020, month: 5, avgPm25: 6.72, avgAqi: 34.7 },
  { year: 2020, month: 6, avgPm25: 7.71, avgAqi: 38.3 },
  { year: 2020, month: 7, avgPm25: 7.75, avgAqi: 38.6 },
  { year: 2020, month: 8, avgPm25: 13.74, avgAqi: 55.1 },
  { year: 2020, month: 9, avgPm25: 31.16, avgAqi: 77.7 },
  { year: 2020, month: 10, avgPm25: 13.15, avgAqi: 56.0 },
  { year: 2020, month: 11, avgPm25: 7.5, avgAqi: 37.6 },
  { year: 2020, month: 12, avgPm25: 10.7, avgAqi: 47.6 },
  { year: 2021, month: 1, avgPm25: 10.14, avgAqi: 47.9 },
  { year: 2021, month: 2, avgPm25: 5.95, avgAqi: 32.5 },
  { year: 2021, month: 3, avgPm25: 5.77, avgAqi: 31.9 },
  { year: 2021, month: 4, avgPm25: 8.77, avgAqi: 43.5 },
  { year: 2021, month: 5, avgPm25: 8.36, avgAqi: 41.6 },
  { year: 2021, month: 6, avgPm25: 4.64, avgAqi: 22.2 },
  { year: 2021, month: 7, avgPm25: 4.9, avgAqi: 26.3 },
  { year: 2021, month: 8, avgPm25: 7.81, avgAqi: 38.0 },
  { year: 2021, month: 9, avgPm25: 8.56, avgAqi: 42.0 },
  { year: 2021, month: 10, avgPm25: 5.35, avgAqi: 28.9 },
  { year: 2021, month: 11, avgPm25: 10.2, avgAqi: 46.4 },
  { year: 2021, month: 12, avgPm25: 5.45, avgAqi: 26.8 },
  { year: 2022, month: 1, avgPm25: 9.93, avgAqi: 45.4 },
  { year: 2022, month: 2, avgPm25: 8.26, avgAqi: 39.9 },
  { year: 2022, month: 3, avgPm25: 5.8, avgAqi: 31.6 },
  { year: 2022, month: 4, avgPm25: 7.61, avgAqi: 38.4 },
  { year: 2022, month: 5, avgPm25: 7.37, avgAqi: 37.4 },
  { year: 2022, month: 6, avgPm25: 5.63, avgAqi: 29.9 },
  { year: 2022, month: 7, avgPm25: 3.0, avgAqi: 16.4 },
  { year: 2022, month: 8, avgPm25: 4.4, avgAqi: 23.7 },
  { year: 2022, month: 9, avgPm25: 7.69, avgAqi: 37.2 },
  { year: 2022, month: 10, avgPm25: 5.73, avgAqi: 30.4 },
  { year: 2022, month: 11, avgPm25: 6.43, avgAqi: 32.0 },
  { year: 2022, month: 12, avgPm25: 9.55, avgAqi: 39.2 },
  { year: 2023, month: 1, avgPm25: 5.17, avgAqi: 28.5 },
  { year: 2023, month: 2, avgPm25: 7.2, avgAqi: 36.7 },
  { year: 2023, month: 3, avgPm25: 3.81, avgAqi: 21.2 },
  { year: 2023, month: 4, avgPm25: 5.13, avgAqi: 28.4 },
  { year: 2023, month: 5, avgPm25: 4.65, avgAqi: 24.4 },
  { year: 2023, month: 6, avgPm25: 4.59, avgAqi: 24.9 },
  { year: 2023, month: 7, avgPm25: 6.15, avgAqi: 33.7 },
  { year: 2023, month: 8, avgPm25: 4.72, avgAqi: 26.3 },
  { year: 2023, month: 9, avgPm25: 11.48, avgAqi: 46.7 },
  { year: 2023, month: 10, avgPm25: 7.23, avgAqi: 39.0 },
  { year: 2023, month: 11, avgPm25: 7.95, avgAqi: 40.5 },
  { year: 2023, month: 12, avgPm25: 8.17, avgAqi: 39.7 },
  { year: 2024, month: 1, avgPm25: 6.12, avgAqi: 32.4 },
  { year: 2024, month: 2, avgPm25: 5.35, avgAqi: 29.5 },
  { year: 2024, month: 3, avgPm25: 4.62, avgAqi: 25.5 },
  { year: 2024, month: 4, avgPm25: 5.5, avgAqi: 29.8 },
  { year: 2024, month: 5, avgPm25: 6.06, avgAqi: 31.8 },
  { year: 2024, month: 6, avgPm25: 8.3, avgAqi: 42.4 },
  { year: 2024, month: 7, avgPm25: 5.98, avgAqi: 31.3 },
  { year: 2024, month: 8, avgPm25: 7.09, avgAqi: 37.0 },
  { year: 2024, month: 9, avgPm25: 9.58, avgAqi: 48.6 },
  { year: 2024, month: 10, avgPm25: 7.67, avgAqi: 34.6 },
  { year: 2024, month: 11, avgPm25: 3.96, avgAqi: 21.7 },
  { year: 2024, month: 12, avgPm25: 9.83, avgAqi: 43.6 },
  { year: 2025, month: 1, avgPm25: 7.9, avgAqi: 40.6 },
  { year: 2025, month: 2, avgPm25: 5.25, avgAqi: 28.9 },
  { year: 2025, month: 3, avgPm25: 5.5, avgAqi: 29.3 },
  { year: 2025, month: 4, avgPm25: 5.8, avgAqi: 31.5 },
  { year: 2025, month: 5, avgPm25: 7.71, avgAqi: 39.6 },
  { year: 2025, month: 6, avgPm25: 7.92, avgAqi: 40.2 },
  { year: 2025, month: 7, avgPm25: 3.15, avgAqi: 17.6 },
  { year: 2025, month: 8, avgPm25: 4.98, avgAqi: 27.1 },
  { year: 2025, month: 9, avgPm25: 6.33, avgAqi: 33.0 },
  { year: 2025, month: 10, avgPm25: 7.12, avgAqi: 38.3 },
  { year: 2025, month: 11, avgPm25: 8.76, avgAqi: 42.0 },
  { year: 2025, month: 12, avgPm25: 11.38, avgAqi: 51.5 },
];

export const AQI_TREND_PEAK = Math.max(...PM25_MONTHLY_TREND.map((p) => p.avgAqi));
