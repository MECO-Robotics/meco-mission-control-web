import { localTodayDate } from "@/lib/dateUtils";
import { useMemo, useState } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { ResponsibleGroupPayload } from "@/types/payloads";
import {
  createResponsibleGroup,
  deleteResponsibleGroup,
  updateResponsibleGroup,
} from "@/lib/auth/records/responsibleGroups";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import { CompactFilterMenu } from "@/features/workspace/shared/filters/workspaceCompactFilterMenu";
import { WorkspaceSortMenu } from "@/features/workspace/shared/filters/WorkspaceSortMenu";
import { buildSingleAddMenuAction } from "@/features/workspace/shared/topbar";
import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import { TeamCard, type TaskFilter } from "./teams/TeamCard";
import { TeamEditor } from "./teams/TeamEditor";
import { buildTeams, visibleTeams } from "./teams/teamWorkload";

const emptyDraft = (seasonId: string, projectId: string | null): ResponsibleGroupPayload => ({
  seasonId,
  name: "",
  icon: "users",
  color: "#4F86C6",
  projectIds: projectId ? [projectId] : [],
  memberIds: [],
  primaryMemberIds: [],
  isArchived: false,
});

export function TeamsView({
  bootstrap,
  selectedSeasonId,
  selectedProjectId,
  onRefresh,
  handleUnauthorized,
  onOpenTask,
  onOpenMember,
  onError,
}: {
  bootstrap: BootstrapPayload;
  selectedSeasonId: string | null;
  selectedProjectId: string | null;
  onRefresh: () => Promise<unknown>;
  handleUnauthorized: () => void;
  onOpenTask: (task: BootstrapPayload["tasks"][number]) => void;
  onOpenMember: (memberId: string) => void;
  onError: (message: string) => void;
}) {
  const [editor, setEditor] = useState<{ editingId?: string; initial: ResponsibleGroupPayload } | null>(null);
  const [saving, setSaving] = useState(false);
  const [taskDrilldown, setTaskDrilldown] = useState<{ groupId: string; filter: TaskFilter } | null>(null);
  const [search, setSearch] = useState("");
  const [archiveFilter, setArchiveFilter] = useState("all");
  const [sortField, setSortField] = useState("name");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const today = localTodayDate();
  const teams = useMemo(
    () => buildTeams(bootstrap, selectedSeasonId, selectedProjectId, today),
    [bootstrap, selectedSeasonId, selectedProjectId, today],
  );
  const visible = visibleTeams(teams, search, archiveFilter, sortField, sortDirection);

  function create() {
    if (saving) return;
    if (!bootstrap.seasons.length) return onError("Create a season before adding a team.");
    const project = bootstrap.projects.find((project) => project.id === selectedProjectId);
    const seasonId =
      selectedSeasonId ?? project?.seasonId ?? (bootstrap.seasons.length === 1 ? bootstrap.seasons[0].id : "");
    setEditor({ initial: emptyDraft(seasonId, project?.seasonId === seasonId ? project.id : null) });
  }

  async function runCommand(command: () => Promise<unknown>, message: string) {
    if (saving) return;
    setSaving(true);
    try {
      await command();
      await onRefresh();
    } catch (error) {
      onError(error instanceof Error ? error.message : message);
    } finally {
      setSaving(false);
    }
  }

  function save(payload: ResponsibleGroupPayload) {
    if (!editor) return;
    const { editingId, initial } = editor;
    return runCommand(async () => {
      if (editingId) {
        // Only changed fields belong to this edit. Archiving and restoring have their own commands.
        const changes = Object.entries(payload).filter(([key, value]) => value !== initial[key as keyof ResponsibleGroupPayload]);
        if (changes.length) await updateResponsibleGroup(editingId, Object.fromEntries(changes), handleUnauthorized);
      } else {
        await createResponsibleGroup(payload, handleUnauthorized);
      }
      setEditor(null);
    }, "Could not save this team.");
  }

  function edit(group: BootstrapPayload["responsibleGroups"][number]) {
    if (saving) return;
    const { seasonId, name, icon, color, projectIds, memberIds, primaryMemberIds, isArchived } = group;
    setEditor({
      editingId: group.id,
      initial: { seasonId, name, icon, color, projectIds, memberIds, primaryMemberIds, isArchived },
    });
  }

  function archive(group: BootstrapPayload["responsibleGroups"][number]) {
    return runCommand(
      () => updateResponsibleGroup(group.id, { isArchived: !group.isArchived }, handleUnauthorized),
      "Could not update this team.",
    );
  }

  function remove(group: BootstrapPayload["responsibleGroups"][number]) {
    const assignedTaskCount = bootstrap.tasks.filter((task) => task.responsibleGroupId === group.id).length;
    const effect = assignedTaskCount
      ? ` ${assignedTaskCount} assigned ${assignedTaskCount === 1 ? "task will" : "tasks will"} become unassigned.`
      : "";
    if (!window.confirm(`Remove ${group.name}?${effect}`)) return;
    return runCommand(() => deleteResponsibleGroup(group.id, handleUnauthorized), "Could not remove this team.");
  }

  return (
    <section className={`panel dense-panel teams-view ${WORKSPACE_PANEL_CLASS}`}>
      <TopbarResponsiveSearch
        actions={
          <>
            <CompactFilterMenu
              activeCount={archiveFilter === "all" ? 0 : 1}
              ariaLabel="Filter teams"
              buttonLabel="Filter"
              iconOnly
              items={[
                {
                  label: "Team status",
                  content: (
                    <select
                      aria-label="Filter teams by status"
                      className="toolbar-filter-select"
                      onChange={(event) => setArchiveFilter(event.target.value)}
                      value={archiveFilter}
                    >
                      <option value="all">All teams</option>
                      <option value="active">Active</option>
                      <option value="archived">Archived</option>
                    </select>
                  ),
                },
              ]}
            />
            <WorkspaceSortMenu
              direction={sortDirection}
              field={sortField}
              label="teams"
              onDirectionChange={setSortDirection}
              onFieldChange={setSortField}
              options={[
                { label: "Name", value: "name" },
                { label: "Planned capacity", value: "capacity" },
                { label: "Estimated work remaining", value: "remaining" },
              ]}
            />
          </>
        }
        ariaLabel="Search teams"
        compactPlaceholder="Search teams"
        onChange={setSearch}
        placeholder="Search teams, people, projects…"
        value={search}
      />

      <WorkspaceTopbarAddMenu
        actions={buildSingleAddMenuAction({ label: "Create team", onSelect: create })}
        ariaLabel="Create team"
        title="Create team"
      />
      {editor && (
        <TeamEditor
          key={editor.editingId ? `edit:${editor.editingId}` : "create"}
          {...editor}
          bootstrap={bootstrap}
          saving={saving}
          onSave={save}
          onCancel={() => setEditor(null)}
        />
      )}
      <div className="teams-list">
        {visible.length ? (
          visible.map((team) => (
            <TeamCard
              key={team.group.id}
              team={team}
              actionsDisabled={saving || editor?.editingId === team.group.id}
              activeFilter={taskDrilldown?.groupId === team.group.id ? taskDrilldown.filter : undefined}
              onFilter={(filter) => setTaskDrilldown({ groupId: team.group.id, filter })}
              edit={edit}
              archive={archive}
              remove={remove}
              onOpenMember={onOpenMember}
              onOpenTask={onOpenTask}
            />
          ))
        ) : (
          <p className="empty-state">
            {search || archiveFilter !== "all" ? "No teams match these filters." : "No teams in this season yet."}
          </p>
        )}
      </div>
    </section>
  );
}
