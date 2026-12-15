export type Measure = { id: string; label: string; definition: string; unit: string; kind: "count" | "measurement" };
export type Reading = Measure & { value: number };
export function formatReadings(readings?: Reading[]) {
  return (readings ?? []).map(m => " · " + m.label + " " + m.value + " " + m.unit).join("");
}
