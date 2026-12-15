import { dependencyRequirement, getTaskDependencyDrafts, newTaskDependency } from "@/lib/appUtils/taskTargets/dependencies";
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskDependencyKind } from "@/types/common";
import type { TaskDependencyDraft, TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { taskDependencyTargets } from "../../shared/task/taskTargeting";
import { TaskDetailsDependencyAddMenu } from "./details/sections/TaskDetailsDependencyAddMenu";
import { TaskDetailsDependencyRowList } from "./TaskDetailsDependencyRowList";

interface TaskDetailsDependenciesSectionProps {
  activeTask: TaskRecord;
  bootstrap: BootstrapPayload;
  canInlineEdit: boolean;
  setTaskDraft?: Dispatch<SetStateAction<TaskPayload>>;
  taskDraft?: TaskPayload;
}

function getDependencyKey(dependency: { id?: string } | undefined, index: number) {
  return dependency?.id ?? `dependency-${index}`;
}

export function TaskDetailsDependenciesSection({
  activeTask,
  bootstrap,
  canInlineEdit,
  setTaskDraft,
  taskDraft,
}: TaskDetailsDependenciesSectionProps) {
  const [selectedKey, setEditingDependencyKey] = useState<string | null>(null);
  const targets = useMemo(() => taskDependencyTargets(bootstrap, activeTask.id), [activeTask.id, bootstrap]);
  const dependencyRows = (
    taskDraft?.taskDependencies ??
    getTaskDependencyDrafts(activeTask, bootstrap)
  ).map((dependency, index) => ({
    ...dependency,
    key: getDependencyKey(dependency, index),
    name: targets.name(dependency.kind, dependency.refId),
  }));
  const incomplete = dependencyRows.find(row => !row.refId.trim());
  const editingDependencyKey = canInlineEdit ? selectedKey ?? incomplete?.key ?? null : null;
  const updateDependencyDraft = (
    dependencyKey: string,
    updates: Partial<TaskDependencyDraft>,
  ) => {
    setTaskDraft?.((current) => {
      const nextDependencyDrafts = [...(current.taskDependencies ?? [])];
      const index = nextDependencyDrafts.findIndex(
        (dependency, currentIndex) => getDependencyKey(dependency, currentIndex) === dependencyKey,
      );
      if (index < 0) {
        return current;
      }

      const existingDraft = nextDependencyDrafts[index];
      nextDependencyDrafts[index] = {
        ...existingDraft,
        ...(updates.kind && updates.kind !== existingDraft.kind ? dependencyRequirement(updates.kind) : {}),
        ...updates,
      };

      return {
        ...current,
        taskDependencies: nextDependencyDrafts,
      };
    });
  };

  const addDependencyDraft = (kind: TaskDependencyKind, refId = "") => {
    const draft = newTaskDependency(kind, refId);
    setTaskDraft?.(current => ({
      ...current,
      taskDependencies: [...(current.taskDependencies ?? []), draft],
    }));
    setEditingDependencyKey(draft.id);
  };

  const removeDependencyDraft = (dependencyKey: string) => {
    setTaskDraft?.((current) => ({
      ...current,
      taskDependencies: (current.taskDependencies ?? []).filter(
        (dependency, currentIndex) => getDependencyKey(dependency, currentIndex) !== dependencyKey,
      ),
    }));
    setEditingDependencyKey((current) => (current === dependencyKey ? null : current));
  };

  return (
    <div className="task-detail-blocker-split-column task-detail-collapsible-field">
      <details className="task-detail-collapsible" open>
        <summary className="task-detail-collapsible-summary task-detail-collapsible-summary-inline">
          <span className="task-detail-collapsible-summary-main">
            <span className="task-detail-collapsible-icon" aria-hidden="true"></span>
            <span className="task-detail-copy">Dependencies</span>
          </span>
          {canInlineEdit ? (
            <TaskDetailsDependencyAddMenu
              className="task-details-section-add-menu task-details-dependency-kind-menu"
              getTargetOptions={targets.options}
              menuClassName="task-details-dependency-menu-popup"
              onAddDependency={addDependencyDraft}
            />
          ) : null}
        </summary>
        <div className="task-detail-collapsible-body">
          {dependencyRows.length > 0 ? (
            <TaskDetailsDependencyRowList
              canInlineEdit={canInlineEdit}
              dependencyRows={dependencyRows}
              editingDependencyKey={editingDependencyKey}
              getDependencyTargetOptions={targets.options}
              removeDependencyDraft={removeDependencyDraft}
              setEditingDependencyKey={setEditingDependencyKey}
              updateDependencyDraft={updateDependencyDraft}
            />
          ) : (
            <p className="task-detail-copy task-detail-empty" style={{ margin: "0.25rem 0 0" }}>
              {canInlineEdit ? "No dependencies yet" : "None"}
            </p>
          )}
        </div>
      </details>
    </div>
  );
}
