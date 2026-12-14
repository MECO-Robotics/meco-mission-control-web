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

// Resolve saved links against the full snapshot. Only new choices are project-scoped.
export function taskDependencyTargets(bootstrap: BootstrapPayload) {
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

  function options(kind: TaskDependencyKind, projectId?: string | null): DropdownOption[] {
    const icon = createElement(icons[kind]);
    if (kind === "part-instance") {
      const subsystems = new Set(bootstrap.subsystems.filter(item => item.projectId === projectId).map(item => item.id));
      return Object.values(parts)
        .filter(part => !projectId || (part.intendedSubsystemId && subsystems.has(part.intendedSubsystemId)))
        .map(part => ({ id: part.id, name: getTaskPartInstanceLabel(part, definitions), icon }));
    }
    const records = kind === "task"
      ? Object.values(tasks).filter(task => !projectId || task.projectId === projectId)
      : Object.values(milestones).filter(item => !projectId || !item.projectIds.length || item.projectIds.includes(projectId));
    return records.sort((a, b) => a.title.localeCompare(b.title))
      .map(item => ({ id: item.id, name: item.title, icon }));
  }

  return { label, name, options, task: (id: string) => tasks[id] };
}
