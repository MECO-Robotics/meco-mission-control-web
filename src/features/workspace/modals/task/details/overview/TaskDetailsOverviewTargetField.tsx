import { EditableHoverIndicator } from "../../../../shared/table/workspaceTableChrome";
import { FilterDropdown } from "../../../../shared/filters/FilterDropdown";
import { getStableToneClassName } from "./taskDetailsOverviewTone";
import { IconManufacturing, IconTasks } from "@/components/shared/Icons";
import type { TaskDetailsOverviewFieldProps } from "./TaskDetailsOverviewFieldProps";

export function TaskDetailsOverviewTargetField({
  canInlineEdit,
  editingField,
  model,
  openTaskEditModal,
  setEditingField,
}: TaskDetailsOverviewFieldProps) {
  return (
    <label
      className={`field task-detail-row task-detail-row-chip task-details-overview-subsystem ${
        canInlineEdit ? "task-details-inline-edit-left" : ""
      }`}
    >
      <span style={{ color: "var(--text-title)" }}>{model.targetLabel}</span>
      {canInlineEdit ? (
        editingField === "target" ? (
          <FilterDropdown
            allLabel={model.emptyTarget}
            ariaLabel={`Set ${model.targetLabel.toLowerCase()}`}
            buttonInlineEditField="target"
            className="task-queue-filter-menu-submenu"
            icon={model.isRobot ? <IconManufacturing /> : <IconTasks />}
            getOptionToneClassName={({ id }) => getStableToneClassName(id)}
            getSelectedToneClassName={selection => selection.length ? getStableToneClassName(selection[0]) : undefined}
            singleSelect={model.isRobot}
            onChange={model.handleTargetChange}
            options={model.targetOptions}
            value={model.targetIds}
          />
        ) : (
          <span className="task-detail-inline-edit-shell task-detail-inline-edit-shell-inline task-detail-inline-edit-shell-inline-left">
            <button
              className="task-detail-inline-edit-trigger task-detail-inline-edit-trigger-inline"
              data-inline-edit-field="target"
              onClick={() => setEditingField("target")}
              type="button"
            >
              <span className={model.targetPillClassName} style={model.targetPillStyle}>
                {model.targetText}
              </span>
            </button>
            <EditableHoverIndicator className="editable-hover-indicator-inline task-detail-inline-edit-indicator" />
          </span>
        )
      ) : (
        <p className="task-detail-copy" onDoubleClick={openTaskEditModal}>
          <span className={model.targetPillClassName} style={model.targetPillStyle}>
            {model.targetText}
          </span>
        </p>
      )}
    </label>
  );
}
