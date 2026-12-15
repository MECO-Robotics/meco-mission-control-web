import type { DropdownOption } from "@/features/workspace/shared/model/workspaceTypes";

const labels = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function compareResourceValues(left: number | string, right: number | string) {
  return typeof left === "number" && typeof right === "number"
    ? left - right
    : labels.compare(String(left), String(right));
}

export function getResourceFilterOptions(values: Iterable<string>): DropdownOption[] {
  return [...new Set(values)].sort(labels.compare).map((value) => ({ id: value, name: value }));
}
