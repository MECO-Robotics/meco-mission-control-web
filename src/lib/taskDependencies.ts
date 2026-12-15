import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskDependencyRecord } from "@/types/recordsExecution";

const READINESS_ORDER = { "not-ready": 0, blocked: 1, qa: 2, ready: 3 } as const;

function meetsReadiness(actual: string | undefined | null, required: string) {
  const rank = (value: string) => READINESS_ORDER[value as keyof typeof READINESS_ORDER];
  return !!actual && rank(actual) >= rank(required);
}

export function isTaskDependencySatisfied(edge: TaskDependencyRecord, bootstrap: BootstrapPayload) {
  if (edge.dependencyType === "soft") return true;
  switch (edge.kind) {
    case "task": {
      const task = bootstrap.tasks.find(item => item.id === edge.refId);
      return task?.status === (edge.requiredState ?? "complete");
    }
    case "milestone": {
      const milestone = bootstrap.milestones.find(item => item.id === edge.refId);
      return meetsReadiness(milestone?.readinessStatus, edge.requiredState ?? "ready");
    }
    case "part-instance": {
      const part = bootstrap.partInstances.find(item => item.id === edge.refId);
      const condition = edge.requiredCondition;
      if (!part || !condition) return false;
      return condition.kind === "physical-location"
        ? part.location.kind === condition.value
        : meetsReadiness(part.readinessStatus, condition.value);
    }
  }
}

export function getTaskWaitingOnDependencies(taskId: string, bootstrap: BootstrapPayload) {
  return bootstrap.taskDependencies.filter(edge =>
    edge.taskId === taskId && !isTaskDependencySatisfied(edge, bootstrap),
  );
}
