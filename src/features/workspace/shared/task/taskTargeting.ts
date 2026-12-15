import { createElement } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskDependencyKind } from "@/types/common";
import { formatIterationVersion } from "@/lib/appUtils/common";
import { indexRecordsById } from "@/lib/recordIds";
import { IconMapPin, IconParts, IconTasks } from "@/components/shared/Icons";
import type { DropdownOption } from "../model/workspaceTypes";

export const TASK_DEPENDENCY_KIND_LABELS: Record<TaskDependencyKind, string> = {
  task: "Task",
  milestone: "Milestone",
  "part-instance": "Part instance",
};

const icons = { task: IconTasks, milestone: IconMapPin, "part-instance": IconParts };

export const TASK_DEPENDENCY_KIND_OPTIONS: DropdownOption[] = (
  Object.keys(TASK_DEPENDENCY_KIND_LABELS) as TaskDependencyKind[]
).map(id => ({ id, name: TASK_DEPENDENCY_KIND_LABELS[id], icon: createElement(icons[id]) }));

export const TASK_DEPENDENCY_TYPE_LABELS = { hard: "Hard", soft: "Soft" } as const;

export function getTaskPartInstanceLabel(
  part: BootstrapPayload["partInstances"][number],
  definitions: Record<string, BootstrapPayload["partDefinitions"][number]>,
) {
  const definition = definitions[part.partDefinitionId];
  const label = definition ? `${definition.name} (${formatIterationVersion(definition.iteration)})` : "Unknown part";
  return `${label} · ${part.id}`;
}

// Resolve links and picker choices against the same workspace snapshot.
export function taskDependencyTargets(bootstrap: BootstrapPayload, sourceTaskId?: string) {
  const tasks = indexRecordsById(bootstrap.tasks);
  const milestones = indexRecordsById(bootstrap.milestones);
  const parts = indexRecordsById(bootstrap.partInstances);
  const definitions = indexRecordsById(bootstrap.partDefinitions);

  function label(kind: TaskDependencyKind, id: string) {
    if (kind === "task") return tasks[id]?.title;
    if (kind === "milestone") return milestones[id]?.title;
    return parts[id] ? getTaskPartInstanceLabel(parts[id], definitions) : undefined;
  }

  function name(kind: TaskDependencyKind, id: string) {
    return label(kind, id) ?? (kind === "part-instance" ? "Unknown part" : `Unknown ${kind}`);
  }

  function options(kind: TaskDependencyKind): DropdownOption[] {
    const icon = createElement(icons[kind]);
    if (kind === "part-instance") {
      return Object.values(parts)
        .map(part => ({ id: part.id, name: getTaskPartInstanceLabel(part, definitions), icon }));
    }
    const records = kind === "task"
      ? Object.values(tasks).filter(task => task.id !== sourceTaskId)
      : Object.values(milestones);
    return records.sort((a, b) => a.title.localeCompare(b.title))
      .map(item => ({ id: item.id, name: item.title, icon }));
  }

  return { label, name, options, task: (id: string) => tasks[id] };
}
