import type { TaskEditCommand, TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import type { BootstrapPayload } from "@/types/bootstrap";
import { requestItem, requestRecord } from "./common";

export function createTask(payload: TaskPayload, operationId: string, onUnauthorized?: () => void) {
  const command = { ...payload, operationId };
  delete command.taskDependencies;
  return requestItem<TaskRecord, typeof command>("/tasks", "POST", command, onUnauthorized);
}

type TaskEditResponse = {
  item: TaskRecord;
  delta?: { action: BootstrapPayload["actions"][number]; previousActionId: string | null };
};

export function updateTaskRecord(
  taskId: string,
  payload: TaskEditCommand,
  onUnauthorized?: () => void,
) {
  return requestRecord<TaskEditResponse, TaskEditCommand>(
    `/tasks/${taskId}`,
    "PATCH",
    payload,
    onUnauthorized,
  );
}

export function deleteTaskRecord(taskId: string, onUnauthorized?: () => void) {
  return requestItem<TaskRecord, never>(`/tasks/${taskId}`, "DELETE", undefined, onUnauthorized);
}
