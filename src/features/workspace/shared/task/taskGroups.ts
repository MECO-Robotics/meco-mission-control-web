import { taskSubsystemLabel } from "./taskFilters";
import { projectOptions } from "@/lib/projectScope";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { resolveWorkspaceColor } from "@/features/workspace/shared/model/workspaceColors";
import { uniqueIds } from "@/lib/recordIds";
import type { ResponsibleGroupRecord, SubsystemRecord, WorkstreamRecord } from "@/types/recordsOrganization";

export type TaskGroupBy = "team" | "subsystem";
export const DEFAULT_TASK_GROUP_BY: TaskGroupBy = "team";
export const TASK_GROUP_OPTIONS = [
  { id: "team", name: "Team" },
  { id: "subsystem", name: "Subsystem" },
];

export interface TaskGroupLabel {
  name: string;
  kind: "team" | "subsystem" | "workstream";
  team?: ResponsibleGroupRecord;
  accentColor: string;
}

export interface TaskGroup {
  id: string;
  label: TaskGroupLabel;
  tasks: TaskRecord[];
}

export function groupTasksByProject(
  tasks: TaskRecord[],
  bootstrap: BootstrapPayload,
  groupBy: TaskGroupBy = DEFAULT_TASK_GROUP_BY,
) {
  const tasksByProject = new Map<string, TaskRecord[]>();
  for (const task of tasks) {
    const group = tasksByProject.get(task.projectId);
    if (group) group.push(task);
    else tasksByProject.set(task.projectId, [task]);
  }
  const projectNames = new Map(projectOptions(bootstrap).map(({ id, name }) => [id, name]));
  const projectOrder = [...new Set([...projectNames.keys(), ...tasksByProject.keys()])];
  return projectOrder.flatMap((projectId) => {
    const projectTasks = tasksByProject.get(projectId);
    if (!projectTasks) return [];
    const project = bootstrap.projects.find(({ id }) => id === projectId);
    const isRobot = project?.projectType === "robot";
    const kind = groupBy === "team" ? "team" : isRobot ? "subsystem" : "workstream";
    const labels = new Map<string, TaskGroupLabel>(groupBy === "team"
      ? bootstrap.responsibleGroups.map(team => [team.id, {
          name: team.name, kind, team, accentColor: team.color,
        }])
      : (isRobot ? bootstrap.subsystems : bootstrap.workstreams)
          .filter((record) => record.projectId === projectId)
          .map((record: SubsystemRecord | WorkstreamRecord) => [record.id, {
            name: "iteration" in record ? taskSubsystemLabel(record) : record.name,
            kind, accentColor: resolveWorkspaceColor(record.color, record.id),
          }]));
    const groups = new Map<string, TaskGroup>();
    for (const task of projectTasks) {
      const ids = groupBy === "team" ? [task.responsibleGroupId ?? ""]
        : uniqueIds(isRobot ? task.subsystemIds : task.workstreamIds);
      for (const id of ids.length ? ids : [""]) {
        let lane = groups.get(id);
        if (!lane) {
          lane = {
            id: `${kind}:${id}`,
            label: labels.get(id) ?? {
              name: id ? `Unavailable ${kind} (${id})` : `Unassigned ${kind}`,
              kind, accentColor: "var(--text-copy)",
            },
            tasks: [],
          };
          groups.set(id, lane);
        }
        lane.tasks.push(task);
      }
    }
    const laneOrder = [...new Set([...labels.keys(), ...groups.keys()])];
    return [{
      id: projectId,
      name: projectNames.get(projectId) ?? "Unavailable project",
      groups: laneOrder.flatMap((id) => groups.has(id) ? [groups.get(id)!] : []),
    }];
  });
}
