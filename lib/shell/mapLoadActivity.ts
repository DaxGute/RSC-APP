/** Feeds the map load splash can name while a request is in flight. */
export const MAP_LOAD_SOURCE_ORDER = ['purple-air', 'clarity', 'daily-aqi'] as const;

export type MapLoadSource = (typeof MAP_LOAD_SOURCE_ORDER)[number];

/** Stable display order so the splash sentence does not shuffle as sets are built. */
export function sourcesInOrder(pending: Iterable<MapLoadSource>): MapLoadSource[] {
  const have = new Set(pending);
  return MAP_LOAD_SOURCE_ORDER.filter((source) => have.has(source));
}
