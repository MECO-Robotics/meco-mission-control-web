import type { CSSProperties } from "react";
import { Workflow } from "lucide-react";
import { IconSubsystems } from "@/components/shared/Icons";
import { TeamIcon } from "../../shared/team/TeamIcon";
import type { TaskGroupLabel } from "@/features/workspace/shared/task/taskGroups";

export function TaskQueueSwimlaneLabel({ name, kind, team, accentColor }: TaskGroupLabel) {
  const icon = kind === "team" ? <TeamIcon team={team} />
    : kind === "subsystem" ? <IconSubsystems /> : <Workflow size={14} />;
  return (
    <span className="task-queue-lane-label">
      <span aria-hidden="true" style={{ "--kanban-lane-accent": accentColor } as CSSProperties}>{icon}</span>
      {name}
    </span>
  );
}
