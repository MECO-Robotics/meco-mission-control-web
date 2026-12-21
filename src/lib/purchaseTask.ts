import { robotManufacturingProject } from "@/lib/taskDisciplines";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { PurchaseKind } from "@/types/common";
import type { TaskRecord } from "@/types/recordsExecution";

import type { PurchaseItemRecord } from "@/types/recordsInventory";

export function purchaseLocked(item?: PurchaseItemRecord) {
  return !!item && (item.approvalStatus !== "pending" || item.orderStatus !== "not-ordered");
}

export function purchaseTaskError(kind: PurchaseKind, task: TaskRecord, bootstrap: BootstrapPayload): string | null {
  if (kind === "cots-goods") {
    return task.manufacturingDetails ? "COTS purchases use Purchasing only. Choose a procurement Task without Manufacturing Details." : null;
  }
  if (task.manufacturingDetails?.fulfillmentSource === "outsourced" && robotManufacturingProject(bootstrap, task)) return null;
  return "Outsourced manufacturing purchases require a Robot Manufacturing task marked for outsourced fulfillment.";
}
