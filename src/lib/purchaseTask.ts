import type { BootstrapPayload } from "@/types/bootstrap";
import type { PurchaseKind } from "@/types/common";
import type { TaskRecord } from "@/types/recordsExecution";

export function purchaseTaskError(kind: PurchaseKind, task: TaskRecord, bootstrap: BootstrapPayload): string | null {
  if (kind === "cots-goods") {
    return task.manufacturingDetails ? "COTS purchases use Purchasing only. Choose a procurement Task without Manufacturing Details." : null;
  }
  const project = bootstrap.projects.find((candidate) => candidate.id === task.projectId);
  const workType = bootstrap.workTypes.find((candidate) => candidate.id === task.workTypeId);
  if (task.manufacturingDetails?.fulfillmentSource === "outsourced" && project?.projectType === "robot" && workType?.projectType === "robot" && workType.code === "manufacturing") return null;
  return "Outsourced manufacturing purchases require a Robot Manufacturing task marked for outsourced fulfillment.";
}
