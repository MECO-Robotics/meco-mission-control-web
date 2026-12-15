import { robotManufacturingProject } from "@/lib/taskDisciplines";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";

// Project and work type pickers can both move a draft out of manufacturing.
export function applyTaskSelection(bootstrap: BootstrapPayload, next: TaskPayload, save: (draft: TaskPayload) => void) {
  if (next.manufacturingDetails && !robotManufacturingProject(bootstrap, next)) {
    if (!window.confirm("Discard the manufacturing details to change this task?")) return;
    save({ ...next, manufacturingDetails: null });
  } else {
    save(next);
  }
}
