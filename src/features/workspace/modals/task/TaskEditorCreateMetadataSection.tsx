import type { Dispatch, SetStateAction } from "react";

import { TASK_STATUS_OPTIONS } from "@/features/workspace/shared/model/workspaceOptions";
import type { TaskPayload } from "@/types/payloads/task";

interface TaskEditorCreateMetadataSectionProps {
  setTaskDraft: Dispatch<SetStateAction<TaskPayload>>;
  taskDraft: TaskPayload;
}

export function TaskEditorCreateMetadataSection({
  setTaskDraft,
  taskDraft,
}: TaskEditorCreateMetadataSectionProps) {
  return (
    <details className="task-details-section-collapse modal-wide">
      <summary className="task-details-section-title task-details-section-summary">
        <span>Task metadata</span>
      </summary>
      <div className="task-details-section-grid">
        <label className="field">
          <span style={{ color: "var(--text-title)" }}>Status</span>
          <select
            onChange={(milestone) =>
              setTaskDraft((current) => ({
                ...current,
                status: milestone.target.value as TaskPayload["status"],
              }))
            }
            style={{
              background: "var(--bg-row-alt)",
              color: "var(--text-title)",
              border: "1px solid var(--border-base)",
            }}
            value={taskDraft.status}
          >
            {TASK_STATUS_OPTIONS.filter(option => option.id !== "complete").map(option => (
              <option key={option.id} value={option.id}>{option.name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span style={{ color: "var(--text-title)" }}>Estimated hours</span>
          <input
            min="0"
            step="any"
            onChange={(milestone) =>
              setTaskDraft((current) => ({
                ...current,
                estimatedHours: Number(milestone.target.value),
              }))
            }
            style={{
              background: "var(--bg-row-alt)",
              color: "var(--text-title)",
              border: "1px solid var(--border-base)",
            }}
            type="number"
            value={taskDraft.estimatedHours}
          />
        </label>
        <div className="checkbox-row modal-wide">
          <label className="checkbox-field">
            <input
              checked={taskDraft.requiresDocumentation}
              onChange={(milestone) =>
                setTaskDraft((current) => ({
                  ...current,
                  requiresDocumentation: milestone.target.checked,
                }))
              }
              type="checkbox"
            />
            <span style={{ color: "var(--text-title)" }}>Requires documentation</span>
          </label>
        </div>
      </div>
    </details>
  );
}
