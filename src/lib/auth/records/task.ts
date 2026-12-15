import type { TaskEditCommand, TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { requestItem } from "./common";

export function createTask(payload: TaskPayload, operationId: string, onUnauthorized?: () => void) {
  const command = { ...payload, operationId };
  delete command.taskDependencies;
  return requestItem<TaskRecord, typeof command>("/tasks", "POST", command, onUnauthorized);
}

export function updateTaskRecord(
  taskId: string,
  payload: TaskEditCommand,
  onUnauthorized?: () => void,
) {
  return requestItem<TaskRecord, TaskEditCommand>(
    `/tasks/${taskId}`,
    "PATCH",
    payload,
    onUnauthorized,
  );
}

export function deleteTaskRecord(taskId: string, onUnauthorized?: () => void) {
  return requestItem<TaskRecord, never>(`/tasks/${taskId}`, "DELETE", undefined, onUnauthorized);
}
