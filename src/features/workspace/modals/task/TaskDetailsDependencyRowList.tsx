import { includeSelectedOptions } from "../../shared/filters/workspaceFilterUtils";
import type { DropdownOption } from "../../shared/model/workspaceTypes";
import type { Dispatch, SetStateAction } from "react";
import type { TaskDependencyKind, TaskDependencyType } from "@/types/common";
import type { PartInstanceDependencyCondition } from "@/types/common";
import type { TaskPayload } from "@/types/payloads/task";
import { IconTasks, IconTrash } from "@/components/shared/Icons";
import { FilterDropdown } from "../../shared/filters/FilterDropdown";
import {
  TASK_DEPENDENCY_KIND_LABELS,
  TASK_DEPENDENCY_KIND_OPTIONS,
  TASK_DEPENDENCY_TYPE_LABELS,
} from "../../shared/task/taskTargeting";
import { TaskDetailReveal } from "./details/TaskDetailReveal";
import { TaskDetailsDependencyEditActions } from "./TaskDetailsDependencyEditActions";

type TaskDependencyDraft = NonNullable<TaskPayload["taskDependencies"]>[number];

interface TaskDetailsDependencyRow {
  dependencyType?: TaskDependencyType | null;
  key: string;
  kind: TaskDependencyKind;
  name: string;
  refId: string;
  requiredState?: string | null;
  requiredCondition?: PartInstanceDependencyCondition;
}

interface TaskDetailsDependencyRowListProps {
  canInlineEdit: boolean;
  dependencyRows: readonly TaskDetailsDependencyRow[];
  editingDependencyKey: string | null;
  getDependencyDefaultState: (kind: TaskDependencyKind) => string;
  getDependencyTargetOptions: (kind: TaskDependencyKind) => DropdownOption[];
  removeDependencyDraft: (dependencyKey: string) => void;
  setEditingDependencyKey: Dispatch<SetStateAction<string | null>>;
  setTaskDraft?: Dispatch<SetStateAction<TaskPayload>>;
  updateDependencyDraft: (dependencyKey: string, updates: Partial<TaskDependencyDraft>) => void;
}

const dependencyTypeOptions = Object.entries(TASK_DEPENDENCY_TYPE_LABELS).map(([type, label]) => ({
  id: type,
  name: label,
  icon: <IconTasks />,
}));

export function TaskDetailsDependencyRowList({
  canInlineEdit,
  dependencyRows,
  editingDependencyKey,
  getDependencyDefaultState,
  getDependencyTargetOptions,
  removeDependencyDraft,
  setEditingDependencyKey,
  setTaskDraft,
  updateDependencyDraft,
}: TaskDetailsDependencyRowListProps) {
  return (
    <div className="task-details-dependency-editor">
      {dependencyRows.map((dependency, index) => {
        const isEditing = canInlineEdit && editingDependencyKey === dependency.key;

        if (isEditing && setTaskDraft) {
          return (
            <div className="task-details-dependency-row task-details-dependency-row-edit" key={dependency.key}>
              <label className="field task-details-dependency-editor-field">
                <span style={{ color: "var(--text-title)" }}>Type</span>
                <FilterDropdown
                  allLabel="Select dependency kind"
                  ariaLabel="Set dependency kind"
                  buttonInlineEditField={`dependency-kind-${index}`}
                  className="task-queue-filter-menu-submenu task-details-dependency-kind-menu"
                  icon={<IconTasks />}
                  menuClassName="task-details-dependency-menu-popup"
                  onChange={([kind]) => {
                    if (kind && kind !== dependency.kind) {
                      updateDependencyDraft(dependency.key, { kind: kind as TaskDependencyKind, refId: "" });
                    }
                  }}
                  options={TASK_DEPENDENCY_KIND_OPTIONS}
                  portalMenu
                  portalMenuPlacement="below"
                  showAllOption={false}
                  singleSelect
                  value={[dependency.kind]}
                />
              </label>
              <label className="field task-details-dependency-editor-field">
                <span style={{ color: "var(--text-title)" }}>Depends on</span>
                <FilterDropdown
                  allLabel={`Select ${TASK_DEPENDENCY_KIND_LABELS[dependency.kind].toLowerCase()}`}
                  ariaLabel="Set dependency target"
                  buttonInlineEditField={`dependency-target-${index}`}
                  className="task-queue-filter-menu-submenu task-details-dependency-target-menu"
                  icon={<IconTasks />}
                  menuClassName="task-details-dependency-menu-popup"
                  onChange={(selection) =>
                    updateDependencyDraft(dependency.key, {
                      refId: selection[0] ?? "",
                    })
                  }
                  options={includeSelectedOptions(
                    getDependencyTargetOptions(dependency.kind),
                    [dependency.refId],
                    id => `${dependency.name} · ${id}`,
                  )}
                  portalMenu
                  portalMenuPlacement="below"
                  showAllOption={false}
                  singleSelect
                  value={dependency.refId ? [dependency.refId] : []}
                />
              </label>
              {dependency.kind === "part-instance" ? (
                <>
                  <label className="field task-details-dependency-editor-field">
                    <span style={{ color: "var(--text-title)" }}>Condition</span>
                    <select
                      onChange={(event) => updateDependencyDraft(dependency.key, {
                        requiredCondition: event.target.value === "physical-location"
                          ? { kind: "physical-location", value: "stock" }
                          : { kind: "derived-readiness", value: "ready" },
                      })}
                      value={dependency.requiredCondition?.kind ?? "physical-location"}
                    >
                      <option value="physical-location">Physical location</option>
                      <option value="derived-readiness">Derived readiness</option>
                    </select>
                  </label>
                  <label className="field task-details-dependency-editor-field">
                    <span style={{ color: "var(--text-title)" }}>
                      {dependency.requiredCondition?.kind === "derived-readiness" ? "Required readiness" : "Required location"}
                    </span>
                    <select
                      onChange={(event) => updateDependencyDraft(dependency.key, {
                        requiredCondition: dependency.requiredCondition?.kind === "derived-readiness"
                          ? { kind: "derived-readiness", value: event.target.value as "not-ready" | "blocked" | "qa" | "ready" }
                          : { kind: "physical-location", value: event.target.value as "stock" | "installed" | "repair" | "retired" | "lost" | "unlocated" },
                      })}
                      value={dependency.requiredCondition?.value ?? "stock"}
                    >
                      {dependency.requiredCondition?.kind === "derived-readiness" ? (
                        <>
                          <option value="not-ready">Not ready</option><option value="blocked">Blocked</option><option value="qa">QA</option><option value="ready">Ready</option>
                        </>
                      ) : (
                        <>
                          <option value="stock">Stock</option><option value="installed">Installed</option><option value="repair">Repair</option><option value="retired">Retired</option><option value="lost">Lost</option><option value="unlocated">Unlocated</option>
                        </>
                      )}
                    </select>
                  </label>
                </>
              ) : (
                <label className="field task-details-dependency-editor-field">
                  <span style={{ color: "var(--text-title)" }}>Required state</span>
                  <input
                    onChange={(event) => updateDependencyDraft(dependency.key, { requiredState: event.target.value })}
                    placeholder={getDependencyDefaultState(dependency.kind)}
                    style={{ background: "var(--bg-panel)", border: "1px solid var(--border-base)", color: "var(--text-title)" }}
                    value={dependency.requiredState ?? ""}
                  />
                </label>
              )}
              <label className="field task-details-dependency-editor-field">
                <span style={{ color: "var(--text-title)" }}>Dependency type</span>
                <FilterDropdown
                  allLabel="Select dependency type"
                  ariaLabel="Set dependency type"
                  buttonInlineEditField={`dependency-type-${index}`}
                  className="task-queue-filter-menu-submenu task-details-dependency-type-menu"
                  icon={<IconTasks />}
                  menuClassName="task-details-dependency-menu-popup"
                  onChange={(selection) =>
                    updateDependencyDraft(dependency.key, {
                      dependencyType: selection[0] as TaskDependencyType,
                    })
                  }
                  options={dependencyTypeOptions}
                  portalMenu
                  portalMenuPlacement="below"
                  showAllOption={false}
                  singleSelect
                  value={[dependency.dependencyType ?? "hard"]}
                />
              </label>
              <TaskDetailsDependencyEditActions
                index={index}
                onDone={() => setEditingDependencyKey(null)}
                onRemove={() => removeDependencyDraft(dependency.key)}
              />
            </div>
          );
        }

        return (
          <div
            className={`workspace-detail-list-item task-detail-list-item task-details-dependency-row ${
              canInlineEdit ? "task-details-dependency-row-with-delete" : ""
            }`}
            key={dependency.key}
          >
            {canInlineEdit ? (
              <button
                aria-label={`Remove dependency ${index + 1}`}
                className="icon-button task-details-dependency-row-remove-button"
                onClick={() => removeDependencyDraft(dependency.key)}
                type="button"
              >
                <IconTrash />
              </button>
            ) : null}
            <div className="task-details-dependency-row-content">
              <TaskDetailReveal
                className="task-detail-ellipsis-reveal"
                style={{ color: "var(--text-title)", fontWeight: 800 }}
                text={dependency.name}
              />
              <TaskDetailReveal
                className="task-detail-ellipsis-reveal"
                style={{ color: "var(--text-copy)", fontSize: "0.8rem" }}
                text={`${TASK_DEPENDENCY_KIND_LABELS[dependency.kind]}${dependency.dependencyType ? ` / ${TASK_DEPENDENCY_TYPE_LABELS[dependency.dependencyType]}` : ""}${dependency.requiredState ? ` / ${dependency.requiredState}` : ""}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
