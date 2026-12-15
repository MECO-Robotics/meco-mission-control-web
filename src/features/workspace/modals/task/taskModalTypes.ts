import type { Dispatch, SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";

export type TaskDetailsEditableField =
  | "title"
  | "summary"
  | "priority"
  | "owner"
  | "assigned"
  | "mentor"
  | "startDate"
  | "dueDate"
  | "targetMilestone"
  | "discipline"
  | "subsystem"
  | "mechanism"
  | "parts";

export interface TaskDetailsSectionProps {
  activeTask: TaskRecord;
  bootstrap: BootstrapPayload;
  canInlineEdit: boolean;
  editingField: TaskDetailsEditableField | null;
  openTaskEditModal: () => void;
  setEditingField: Dispatch<SetStateAction<TaskDetailsEditableField | null>>;
  setTaskDraft?: Dispatch<SetStateAction<TaskPayload>>;
  taskDraft?: TaskPayload;
}
