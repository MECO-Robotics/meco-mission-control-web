import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import type { TaskDependencyKind } from "@/types/common";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskDependencyDraft } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";

export function getTaskDependencyDrafts(
  task: TaskRecord,
  bootstrap?: BootstrapPayload,
): TaskDependencyDraft[] {
  return (bootstrap?.taskDependencies ?? [])
    .filter((dependency) => dependency.taskId === task.id)
    .map(({ id, kind, refId, requiredState, requiredCondition, dependencyType }) => ({
      id, kind, refId, requiredState, requiredCondition, dependencyType,
    }));
}

export function dependencyRequirement(kind: TaskDependencyKind): Pick<TaskDependencyDraft, "requiredState" | "requiredCondition"> {
  return kind === "part-instance"
    ? { requiredState: undefined, requiredCondition: { kind: "physical-location", value: "stock" } }
    : { requiredState: kind === "milestone" ? "ready" : "complete", requiredCondition: undefined };
}

export function newTaskDependency(kind: TaskDependencyKind, refId = ""): TaskDependencyDraft & { id: string } {
  return { id: createClientOperationId(), kind, refId, dependencyType: "hard", ...dependencyRequirement(kind) };
}
