import { getTaskDependencyDrafts } from "@/lib/appUtils/taskTargets/dependencies";
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskDependencyKind, TaskDependencyType } from "@/types/common";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { taskDependencyTargets } from "../../shared/task/taskTargeting";
import { TaskDetailsDependencyAddMenu } from "./details/sections/TaskDetailsDependencyAddMenu";
import { TaskDetailsDependencyRowList } from "./TaskDetailsDependencyRowList";

interface TaskDetailsDependenciesSectionProps {
  activeTask: TaskRecord;
  bootstrap: BootstrapPayload;
  canInlineEdit: boolean;
  collapsibleOpen: boolean;
  onCollapsibleToggle: (open: boolean) => void;
  setTaskDraft?: Dispatch<SetStateAction<TaskPayload>>;
  targetProjectId?: string | null;
  taskDraft?: TaskPayload;
}

function getDependencyDefaultState(kind: TaskDependencyKind) {
  return kind === "milestone" ? "ready" : "complete";
}

function getDefaultPartInstanceCondition(): NonNullable<TaskPayload["taskDependencies"]>[number]["requiredCondition"] {
  return { kind: "physical-location", value: "stock" };
}

function getDependencyKey(dependency: { id?: string } | undefined, index: number) {
  return dependency?.id ?? `dependency-${index}`;
}

export function TaskDetailsDependenciesSection({
  activeTask,
  bootstrap,
  canInlineEdit,
  collapsibleOpen,
  onCollapsibleToggle,
  setTaskDraft,
  targetProjectId,
  taskDraft,
}: TaskDetailsDependenciesSectionProps) {
  const [editingDependencyKey, setEditingDependencyKey] = useState<string | null>(null);
  const placeholderDependencyKey = useMemo(() => {
    if (!canInlineEdit) {
      return null;
    }

    const dependencyDrafts = taskDraft?.taskDependencies ?? [];
    const placeholderIndex = dependencyDrafts.findIndex((dependency) => !dependency.refId.trim());
    return placeholderIndex >= 0
      ? getDependencyKey(dependencyDrafts[placeholderIndex], placeholderIndex)
      : null;
  }, [canInlineEdit, taskDraft?.taskDependencies]);

  useEffect(() => {
    if (placeholderDependencyKey !== null) {
      setEditingDependencyKey(placeholderDependencyKey);
    }
  }, [activeTask.id, placeholderDependencyKey]);

  const targets = useMemo(() => taskDependencyTargets(bootstrap), [bootstrap]);
  const dependencyRows = (
    taskDraft?.taskDependencies ??
    getTaskDependencyDrafts(activeTask, bootstrap)
  ).map((dependency, index) => ({
    ...dependency,
    key: getDependencyKey(dependency, index),
    name: targets.name(dependency.kind, dependency.refId),
  }));
  const getDependencyTargetOptions = (kind: TaskDependencyKind) => targets.options(kind, targetProjectId);

  const updateDependencyDraft = (
    dependencyKey: string,
    updates: Partial<NonNullable<TaskPayload["taskDependencies"]>[number]>,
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
        requiredState:
          updates.kind !== undefined && updates.kind !== existingDraft.kind
            ? updates.kind === "part-instance" ? undefined : getDependencyDefaultState(updates.kind)
            : updates.requiredState ?? existingDraft.requiredState,
        requiredCondition:
          updates.kind !== undefined && updates.kind !== existingDraft.kind
            ? updates.kind === "part-instance" ? getDefaultPartInstanceCondition() : undefined
            : updates.requiredCondition ?? existingDraft.requiredCondition,
        ...updates,
      };

      return {
        ...current,
        taskDependencies: nextDependencyDrafts,
      };
    });
  };

  const addDependencyDraft = (kind: TaskDependencyKind, refId = "") => {
    const dependencyId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `dependency-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    setTaskDraft?.((current) => ({
      ...current,
      taskDependencies: [
        ...(current.taskDependencies ?? []),
        {
          id: dependencyId,
          kind,
          refId,
          ...(kind === "part-instance"
            ? { requiredCondition: getDefaultPartInstanceCondition() }
            : { requiredState: getDependencyDefaultState(kind) }),
          dependencyType: "hard" as TaskDependencyType,
        },
      ],
    }));
    setEditingDependencyKey(dependencyId);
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
      <details
        className="task-detail-collapsible"
        open={collapsibleOpen}
        onToggle={(milestone) => {
          const nextOpen = milestone.currentTarget.open;
          onCollapsibleToggle(nextOpen);
        }}
      >
        <summary className="task-detail-collapsible-summary task-detail-collapsible-summary-inline">
          <span className="task-detail-collapsible-summary-main">
            <span className="task-detail-collapsible-icon" aria-hidden="true"></span>
            <span className="task-detail-copy">Dependencies</span>
          </span>
          {canInlineEdit ? (
            <TaskDetailsDependencyAddMenu
              className="task-details-section-add-menu task-details-dependency-kind-menu"
              getTargetOptions={getDependencyTargetOptions}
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
              getDependencyDefaultState={getDependencyDefaultState}
              getDependencyTargetOptions={getDependencyTargetOptions}
              removeDependencyDraft={removeDependencyDraft}
              setEditingDependencyKey={setEditingDependencyKey}
              setTaskDraft={setTaskDraft}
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
