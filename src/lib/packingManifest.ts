export interface PackingLine {
  id: string;
  container: string;
  item: string;
  planned: number;
  packed: number;
  returned: number;
  consumed: number;
}

export interface PackingManifest {
  id: string;
  revision: number;
  lines: PackingLine[];
}

export function packingProblem(lines: PackingLine[]): string | null {
  if (!Array.isArray(lines) || lines.length > 500) return "A manifest supports up to 500 lines.";
  if (lines.some(row => !row || typeof row.id !== "string" || !row.id || row.id.length > 100 ||
    typeof row.container !== "string" || !row.container.trim() || row.container.trim().length > 120 ||
    typeof row.item !== "string" || !row.item.trim() || row.item.trim().length > 160)) return "Give each line an item name and container.";
  if (new Set(lines.map(row => row.id)).size !== lines.length) return "Packing line IDs must be unique.";
  if (lines.some(row => [row.planned, row.packed, row.returned, row.consumed].some(count => !Number.isInteger(count) || count < 0 || count > 100000) || row.planned < 1)) return "Enter whole counts up to 100,000 and plan at least one item per line.";
  if (lines.some(row => row.packed > row.planned)) return "Packed quantities must fit the planned quantities.";
  if (lines.some(row => row.returned + row.consumed > row.packed)) return "Returned and consumed quantities exceed the packed quantity.";
  return null;
}

export function isPackingMilestone(type: string) {
  return ["competition", "practice", "demo"].includes(type);
}

export function preservesPackedItems(current: PackingLine[], next: PackingLine[]) {
  const byId = new Map(next.map(line => [line.id, line]));
  return current.every(line => {
    if (!line.packed) return true;
    const updated = byId.get(line.id);
    return updated?.item === line.item && updated.container === line.container;
  });
}
