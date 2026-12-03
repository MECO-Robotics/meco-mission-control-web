export const DAY_MS = 86_400_000;

export function utcTimestamp(value: string | null): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time;
}
