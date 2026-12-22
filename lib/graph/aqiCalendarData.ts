/**
 * Daily AQI helpers. `dateKeyFromIso` is used by the graph tab.
 * Daily pipeline rows are stamped near 00:07 UTC, so the ISO date prefix is the intended day key.
 */

function dateKeyLocal(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parse an ISO timestamp into a `YYYY-MM-DD` key.
 * Date-only and UTC-stamped daily rows keep the ISO date prefix; other timestamps use the device calendar day.
 */
export function dateKeyFromIso(iso: string): string | null {
  if (typeof iso === 'string' && iso.length >= 10) {
    const candidate = iso.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return candidate;
  }
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return dateKeyLocal(d);
}
