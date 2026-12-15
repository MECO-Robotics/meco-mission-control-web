import { isStudentRole } from "@/lib/appUtils/common";
import { Archive, ArchiveRestore, Ellipsis, Pencil, Trash2 } from "lucide-react";
import type { MemberRecord, ResponsibleGroupRecord } from "@/types/recordsOrganization";
import type { TaskRecord } from "@/types/recordsExecution";
import { formatTaskStatusLabel } from "../../shared/model/workspaceOptions";
import { TeamIcon } from "../../shared/team/TeamIcon";
import type { Team } from "./teamWorkload";

export type TaskFilter = "open" | "blocked" | "overdue";

interface TeamCardProps {
  team: Team;
  actionsDisabled: boolean;
  activeFilter?: TaskFilter;
  onFilter: (filter: TaskFilter) => void;
  edit: (group: ResponsibleGroupRecord) => void;
  archive: (group: ResponsibleGroupRecord) => void;
  remove: (group: ResponsibleGroupRecord) => void;
  onOpenMember: (id: string) => void;
  onOpenTask: (task: TaskRecord) => void;
}

function formatHours(hours: number) {
  return hours.toFixed(1) + "h";
}

export function TeamCard({
  team,
  actionsDisabled,
  activeFilter,
  onFilter,
  edit,
  archive,
  remove,
  onOpenMember,
  onOpenTask,
}: TeamCardProps) {
  const { group, workload, capacity, coverage, primary, secondary, contributors } = team;
  const { open: openTasks, blocked, overdue, completed, remaining, pie } = workload;
  const drilldownTasks = activeFilter ? workload[activeFilter] : workload.unfinished;
  const metric = (label: string, count: number, filter: "blocked" | "overdue") => (
    <button
      type="button"
      className={`team-task-status-filter is-${filter}`}
      aria-label={`${label} ${count}`}
      aria-pressed={activeFilter === filter}
      key={filter}
      onClick={() => onFilter(filter)}
    >
      <span className="team-metric-label">{label}</span> <strong className={`is-${filter}`}>{count}</strong>
    </button>
  );
  const memberSection = (label: string, sectionMembers: MemberRecord[]) => {
    const students = sectionMembers.filter(member => isStudentRole(member.role)).length;
    const mentors = sectionMembers.filter((member) => member.role === "mentor").length;
    return (
      <details className="team-member-section" key={label} open={label === "Primary"}>
        <summary>
          {label}
          <span className="team-member-counts">
            <span>
              <small>S:</small>
              <strong>{students}</strong>
            </span>
            <span>
              <small>M:</small>
              <strong>{mentors}</strong>
            </span>
          </span>
        </summary>
        <div className="team-member-grid">
          {sectionMembers.map((member) => {
            const { open, blocked, overdue, hours, planned: memberCapacity } = team.memberLoad(member);
            const capacityState =
              hours > memberCapacity ? "is-over-capacity" : hours === memberCapacity ? "is-at-capacity" : "";
            const percent = memberCapacity
              ? Math.min(100, Math.round((hours / memberCapacity) * 100))
              : hours > 0
                ? 100
                : 0;
            return (
              <button className="team-member-load" key={member.id} onClick={() => onOpenMember(member.id)}>
                <span className="team-member-name">
                  {member.name}
                  {member.role === "lead" || member.role === "mentor" ? (
                    <small>{member.role === "lead" ? "L" : "M"}</small>
                  ) : null}
                </span>
                <span
                  className="team-member-task-metrics"
                  aria-label={`${open} open, ${blocked} blocked, ${overdue} overdue`}
                >
                  {open > 0 ? (
                    <span className="is-open">
                      <strong>{open}</strong> open
                    </span>
                  ) : null}
                  {blocked > 0 ? (
                    <span className="is-blocked">
                      <strong>{blocked}</strong> blocked
                    </span>
                  ) : null}
                  {overdue > 0 ? (
                    <span className="is-overdue">
                      <strong>{overdue}</strong> overdue
                    </span>
                  ) : null}
                </span>
                <span
                  className={`team-member-capacity ${capacityState}`}
                  aria-label={`${formatHours(hours)} remaining / ${formatHours(memberCapacity)} planned weekly`}
                >
                  {hours.toFixed(1)}/{memberCapacity.toFixed(1)}hrs
                </span>
                <span className={`team-capacity-track ${capacityState}`}>
                  <i style={{ width: `${percent}%` }} />
                </span>
              </button>
            );
          })}
          {!sectionMembers.length ? <p className="empty-state">No {label.toLowerCase()} members.</p> : null}
        </div>
      </details>
    );
  };
  return (
    <article className="panel-card team-card" style={{ borderTopColor: group.color }}>
      <header className="panel-header team-card-header">
        <div className="team-card-identity">
          <h2>
            <TeamIcon team={group} size={18} />
            {group.name}
            {group.isArchived ? " · Archived" : ""}
          </h2>
          {group.projectIds.length ? <span>{team.projectsLabel}</span> : null}
        </div>
        <div className="metric-grid">
          <div
            aria-label={`${formatHours(capacity)} planned weekly capacity; one week covers ${Math.round(coverage)}% of ${formatHours(remaining)} estimated hours remaining`}
          >
            <span
              className="team-metric-pie is-capacity"
              style={{ "--team-metric-progress": `${coverage}%` } as React.CSSProperties}
              aria-hidden="true"
            />
            <span className="team-metric-label">Capacity</span>
            <strong>
              {formatHours(capacity)} / {formatHours(remaining)}
            </strong>
          </div>
          <div className="team-task-breakdown">
            <span
              className={`team-task-pie${pie.total === 0 ? " is-empty" : ""}`}
              role="img"
              aria-label={`${pie.other} open, ${blocked.length} blocked, ${pie.overdueOnly} overdue, and ${completed} completed tasks`}
              style={
                {
                  "--team-task-open-end": `${pie.openEnd}deg`,
                  "--team-task-blocked-end": `${pie.blockedEnd}deg`,
                  "--team-task-overdue-end": `${pie.overdueEnd}deg`,
                } as React.CSSProperties
              }
            />
            <span className="team-task-legend">
              <button
                type="button"
                className="team-task-open-filter"
                aria-label={`Open ${openTasks.length}`}
                aria-pressed={activeFilter === "open"}
                onClick={() => onFilter("open")}
              >
                Open <strong>{openTasks.length}</strong>
              </button>
              <span>
                Done <strong>{completed}</strong>
              </span>
              {metric("Blocked", blocked.length, "blocked")}
              {metric("Overdue", overdue.length, "overdue")}
            </span>
          </div>
        </div>
        <details
          className="team-actions-menu"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("button")) event.currentTarget.open = false;
          }}
        >
          <summary aria-label={`Actions for ${group.name}`} title="Team actions">
            <Ellipsis aria-hidden="true" size={18} />
          </summary>
          <div className="team-actions-menu-panel" role="menu" aria-label={`${group.name} actions`}>
            <button
              aria-label={`Edit ${group.name}`}
              className="icon-button"
              disabled={actionsDisabled}
              onClick={() => edit(group)}
              title="Edit"
              type="button"
            >
              <Pencil aria-hidden="true" size={16} />
            </button>
            <button
              aria-label={`${group.isArchived ? "Restore" : "Archive"} ${group.name}`}
              className="icon-button"
              disabled={actionsDisabled}
              onClick={() => void archive(group)}
              title={group.isArchived ? "Restore" : "Archive"}
              type="button"
            >
              {group.isArchived ? (
                <ArchiveRestore aria-hidden="true" size={16} />
              ) : (
                <Archive aria-hidden="true" size={16} />
              )}
            </button>
            <button
              aria-label={`Remove ${group.name}`}
              className="icon-button"
              disabled={actionsDisabled}
              onClick={() => void remove(group)}
              title="Remove"
              type="button"
            >
              <Trash2 aria-hidden="true" size={16} />
            </button>
          </div>
        </details>
      </header>
      <div className="team-load">
        {memberSection("Primary", primary)}
        {memberSection("Secondary", secondary)}
        {contributors.length ? memberSection("Assigned contributors", contributors) : null}
      </div>
      <details open={activeFilter !== undefined}>
        <summary>
          {activeFilter !== undefined ? `${activeFilter[0].toUpperCase()}${activeFilter.slice(1)} tasks` : "Tasks"}
        </summary>
        {drilldownTasks.length ? (
          drilldownTasks.map((task) => (
            <button className="ghost-button" key={task.id} onClick={() => onOpenTask(task)}>
              {task.title} · {formatTaskStatusLabel(task.status)}
            </button>
          ))
        ) : (
          <p>No tasks match this metric.</p>
        )}
      </details>
    </article>
  );
}
