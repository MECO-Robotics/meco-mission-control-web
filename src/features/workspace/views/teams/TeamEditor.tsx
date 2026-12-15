import { indexRecordsById } from "@/lib/recordIds";
import { includeSelectedOptions } from "../../shared/filters/workspaceFilterUtils";
import { useState } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { ResponsibleGroupPayload } from "@/types/payloads";
import type { ResponsibleGroupIcon } from "@/types/recordsOrganization";
import { MEMBER_ROLE_LABELS } from "@/types/common";
import { isMemberActiveInSeason, isStudentRole } from "@/lib/appUtils/common";
import { FilterDropdown } from "../../shared/filters/FilterDropdown";
import { TEAM_ICONS, TeamIcon } from "../../shared/team/TeamIcon";
import { WorkspaceColorField } from "../../modals/WorkspaceColorField";

type Draft = ResponsibleGroupPayload;

interface TeamEditorProps {
  bootstrap: BootstrapPayload;
  editingId?: string;
  initial: Draft;
  saving: boolean;
  onSave: (draft: Draft) => void;
  onCancel: () => void;
}

export function TeamEditor({ bootstrap, editingId, initial, saving, onSave, onCancel }: TeamEditorProps) {
  const [draft, setDraft] = useState(initial);
  const projects = bootstrap.projects.filter((project) => project.seasonId === draft.seasonId);
  const members = bootstrap.members.filter((member) => isMemberActiveInSeason(member, draft.seasonId));
  const memberById = indexRecordsById(bootstrap.members);
  const projectById = indexRecordsById(bootstrap.projects);

  function selectSeason(seasonId: string) {
    const active = new Set(
      bootstrap.members.filter((member) => isMemberActiveInSeason(member, seasonId)).map((member) => member.id),
    );
    setDraft({
      ...draft,
      seasonId,
      projectIds: [],
      memberIds: draft.memberIds.filter((id) => active.has(id)),
      primaryMemberIds: draft.primaryMemberIds.filter((id) => active.has(id)),
    });
  }

  const projectOptions = includeSelectedOptions(
    projects.map(({ id, name }) => ({ id, name })),
    draft.projectIds,
    id => projectById[id]?.name ?? `Unavailable project · ${id}`,
  );
  const memberOptions = includeSelectedOptions(
    members.map(member => ({ id: member.id, name: `${member.name} · ${MEMBER_ROLE_LABELS[member.role]}` })),
    draft.memberIds,
    id => memberById[id]?.name ?? `Unavailable member · ${id}`,
  );

  function primaryAction(id: string) {
    if (draft.primaryMemberIds.includes(id)) return <span className="muted-copy">Primary team</span>;
    const primary = bootstrap.responsibleGroups.find(
      (group) => group.seasonId === draft.seasonId && !group.isArchived && group.primaryMemberIds.includes(id),
    );
    return (
      <button
        className="secondary-action"
        type="button"
        onClick={() => setDraft({ ...draft, primaryMemberIds: [...draft.primaryMemberIds, id] })}
      >
        {primary && primary.id !== editingId ? `Make primary · currently ${primary.name}` : "Make primary"}
      </button>
    );
  }

  return (
    <form
      className="compact-form teams-editor"
      inert={saving}
      onSubmit={(event) => {
        event.preventDefault();
        if (!saving && draft.seasonId && draft.name.trim().length >= 2) onSave({ ...draft, name: draft.name.trim() });
      }}
    >
      <h3>{editingId ? "Edit team" : "Create team"}</h3>
      {!initial.seasonId && (
        <label className="field">
          <span>Season</span>
          <select required value={draft.seasonId} onChange={(event) => selectSeason(event.target.value)}>
            <option value="" disabled>
              Choose season
            </option>
            {bootstrap.seasons.map((season) => (
              <option key={season.id} value={season.id}>
                {season.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span>Name</span>
        <input
          required
          minLength={2}
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Icon</span>
        <select
          value={draft.icon}
          onChange={(event) => setDraft({ ...draft, icon: event.target.value as ResponsibleGroupIcon })}
        >
          {Object.entries(TEAM_ICONS).map(([icon, { label }]) => (
            <option key={icon} value={icon}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <WorkspaceColorField
        label="Team color"
        seed={draft.name}
        value={draft.color}
        onChange={(color) => setDraft({ ...draft, color })}
      />
      <div className="team-icon-preview">
        <TeamIcon team={{ ...draft, name: draft.name || "New team" }} size={20} />
        <span>{draft.name || "New team"}</span>
      </div>
      {draft.seasonId && (
        <>
          <div className="field">
            <span>Projects</span>
            <FilterDropdown
              allLabel="Select projects"
              ariaLabel="Team projects"
              searchInTopbar
              compactSummary
              buttonContent={
                <span>{draft.projectIds.length ? `Projects (${draft.projectIds.length})` : "Select projects"}</span>
              }
              onChange={(projectIds) => setDraft((current) => ({ ...current, projectIds }))}
              options={projectOptions}
              showAllOption={false}
              value={draft.projectIds}
            />
            {draft.projectIds.length > 0 && (
              <small>
                {draft.projectIds.map((id) => projectById[id]?.name ?? `Unavailable · ${id}`).join(", ")}
              </small>
            )}
          </div>
          <fieldset className="field">
            <legend>Members</legend>
            <p className="team-primary-help">
              Students can belong to several teams. Mark which selected students list this as their primary team.
            </p>
            <FilterDropdown
              allLabel="Select members"
              ariaLabel="Team members"
              searchInTopbar
              compactSummary
              buttonContent={
                <span>{draft.memberIds.length ? `Members (${draft.memberIds.length})` : "Select members"}</span>
              }
              onChange={(memberIds) =>
                setDraft((current) => ({
                  ...current,
                  memberIds,
                  primaryMemberIds: current.primaryMemberIds.filter((id) => memberIds.includes(id)),
                }))
              }
              options={memberOptions}
              showAllOption={false}
              value={draft.memberIds}
            />
            {draft.memberIds.map((id) => {
              const member = memberById[id];
              return (
                <div className="team-member-option" key={id}>
                  {member ? (
                    <>
                      <span>
                        {member.name} · {MEMBER_ROLE_LABELS[member.role]}
                      </span>
                      {isStudentRole(member.role) && primaryAction(id)}
                    </>
                  ) : (
                    <span className="muted-copy">Unavailable member · {id}</span>
                  )}
                </div>
              );
            })}
          </fieldset>
        </>
      )}
      <div className="modal-actions">
        <button className="secondary-action" type="button" disabled={saving} onClick={onCancel}>
          Cancel
        </button>
        <button className="primary-action" disabled={saving || !draft.seasonId || draft.name.trim().length < 2}>
          {saving ? "Saving…" : "Save team"}
        </button>
      </div>
    </form>
  );
}
