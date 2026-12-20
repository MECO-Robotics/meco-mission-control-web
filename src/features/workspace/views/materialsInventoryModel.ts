import type { MaterialRecord } from "@/types/recordsInventory";
import { filterSelectionIncludes } from "@/features/workspace/shared/filters/workspaceFilterUtils";

export interface MaterialInventoryFilters {
  search: string;
  name: string[];
  category: string[];
  quantity: string[];
  location: string[];
  vendor: string[];
  stock: string[];
}

export type MaterialSortField = "name" | "category" | "quantity" | "location" | "vendor" | "status";
export type MaterialSortDirection = "ascending" | "descending";

type MaterialStockValues = Pick<MaterialRecord, "onHandQuantity" | "reorderPoint">;

export function isMaterialBelowReorder(material: MaterialStockValues) {
  return material.onHandQuantity !== null && material.reorderPoint !== null && material.onHandQuantity < material.reorderPoint;
}

export function isMaterialLow(material: MaterialStockValues) {
  return material.onHandQuantity !== null && material.reorderPoint !== null && material.onHandQuantity <= material.reorderPoint;
}

export function matchesMaterialStockFilter(material: MaterialStockValues, filters: string[]) {
  if (filters.length === 0) {
    return true;
  }

  const isUnknown = material.onHandQuantity === null;
  const isBelowReorder = isMaterialBelowReorder(material);
  const isLowStock = isMaterialLow(material);

  return filters.some((filter) => {
    if (filter === "below-reorder") {
      return isBelowReorder;
    }
    if (filter === "low") {
      return isLowStock;
    }
    if (filter === "ok") {
      return !isUnknown && !isLowStock;
    }
    if (filter === "unknown") {
      return isUnknown;
    }
    return false;
  });
}

function preferredVendor(material: MaterialRecord, vendorNames: Record<string, string>) {
  return material.preferredVendorId ? vendorNames[material.preferredVendorId] ?? "Unknown vendor" : "No preferred vendor";
}

export function filterMaterialInventory(
  materials: MaterialRecord[],
  filters: MaterialInventoryFilters,
  vendorNames: Record<string, string> = {},
) {
  const search = filters.search.trim().toLowerCase();

  return materials.filter((material) => {
    const quantity = `${material.onHandQuantity ?? "Unknown"} / ${material.reorderPoint ?? "Not set"}`;
    const location = material.location || "Unassigned";
    const vendor = preferredVendor(material, vendorNames);
    const matchesSearch =
      !search ||
      material.name.toLowerCase().includes(search) ||
      vendor.toLowerCase().includes(search) ||
      location.toLowerCase().includes(search);

    return (
      matchesSearch &&
      filterSelectionIncludes(filters.name, material.name) &&
      filterSelectionIncludes(filters.category, material.category) &&
      filterSelectionIncludes(filters.quantity, quantity) &&
      filterSelectionIncludes(filters.location, location) &&
      filterSelectionIncludes(filters.vendor, vendor) &&
      matchesMaterialStockFilter(material, filters.stock)
    );
  });
}

const compareText = new Intl.Collator(undefined, { numeric: true }).compare;

export function sortMaterialInventory(
  materials: MaterialRecord[],
  field: MaterialSortField,
  direction: MaterialSortDirection,
  vendorNames: Record<string, string> = {},
) {
  const multiplier = direction === "ascending" ? 1 : -1;
  const compare = (left: MaterialRecord, right: MaterialRecord) => {
    let result = 0;

    switch (field) {
      case "name":
        result = compareText(left.name, right.name);
        break;
      case "category":
        result = compareText(left.category, right.category);
        break;
      case "quantity":
        if (left.onHandQuantity === null || right.onHandQuantity === null) {
          if (left.onHandQuantity === null && right.onHandQuantity !== null) return 1;
          if (left.onHandQuantity !== null && right.onHandQuantity === null) return -1;
          result = (left.reorderPoint ?? Infinity) - (right.reorderPoint ?? Infinity);
        } else {
          result = left.onHandQuantity - right.onHandQuantity || (left.reorderPoint ?? Infinity) - (right.reorderPoint ?? Infinity);
        }
        break;
      case "location":
        result = compareText(left.location || "Unassigned", right.location || "Unassigned");
        break;
      case "vendor":
        result = compareText(preferredVendor(left, vendorNames), preferredVendor(right, vendorNames));
        break;
      case "status":
        result = Number(matchesMaterialStockFilter(left, ["low"])) - Number(matchesMaterialStockFilter(right, ["low"]));
        break;
    }

    return multiplier * (result || compareText(left.name, right.name));
  };

  return [...materials].sort(compare);
}
