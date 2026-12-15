export function uniqueIds(values: Array<string | null | undefined>) {
  if (values.length < 2) return values[0] ? [values[0]] : [];
  return Array.from(new Set(values.filter((value): value is string => Boolean(value))));
}

export function indexRecordsById<T extends { id: string }>(items: readonly T[]) {
  const index: Record<string, T> = Object.create(null);
  for (const item of items) index[item.id] = item;
  return index;
}
