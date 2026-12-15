import type { ChangeEvent, CSSProperties, Dispatch, SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { getWorkspaceFilterToneClassName } from "@/features/workspace/shared/filters/workspaceFilterTone";
import { getTaskDisciplineColor } from "@/features/workspace/shared/task/taskDisciplineColors";
import { getTaskPartInstanceLabel } from "../../../../shared/task/taskTargeting";
import { normalizeTaskTargetPayload, taskPartPlacement } from "@/lib/appUtils/taskTargets/normalization";
import { removeTaskMechanism } from "@/lib/appUtils/taskTargets/selection";
import { indexRecordsById } from "@/lib/recordIds";
import { formatIterationVersion } from "@/lib/appUtils/common";
import { getWorkTypesForProject } from "@/lib/taskDisciplines";
import type { TaskDetailsEditableField } from "../../taskModalTypes";

interface UseTaskDetailsAdvancedSectionModelArgs {
  activeTask: TaskRecord;
  bootstrap: BootstrapPayload;
  setEditingField: Dispatch<SetStateAction<TaskDetailsEditableField | null>>;
  setTaskDraft?: Dispatch<SetStateAction<TaskPayload>>;
  taskDraft?: TaskPayload;
}

export function useTaskDetailsAdvancedSectionModel({
  activeTask,
  bootstrap,
  setEditingField,
  setTaskDraft,
  taskDraft,
}: UseTaskDetailsAdvancedSectionModelArgs) {
  const editableTask = taskDraft ?? activeTask;
  const selectedProject =
    bootstrap.projects.find((project) => project.id === editableTask.projectId) ?? null;
  const availableDisciplines = getWorkTypesForProject(bootstrap, selectedProject);
  const mechanismsById = indexRecordsById(bootstrap.mechanisms);
  const partInstancesById = indexRecordsById(bootstrap.partInstances);
  const partDefinitionsById = indexRecordsById(bootstrap.partDefinitions);
  const workTypesById = indexRecordsById(bootstrap.workTypes);
  const selectedPrimaryTargetId = editableTask.subsystemIds[0] ?? "";
  const projectMechanisms = bootstrap.mechanisms.filter(
    (mechanism) => mechanism.subsystemId === selectedPrimaryTargetId,
  );
  const projectPartInstances = bootstrap.partInstances.filter(
    part => taskPartPlacement(part).subsystemId === selectedPrimaryTargetId,
  );
  const getMechanismLabel = (mechanism: BootstrapPayload["mechanisms"][number]) =>
    `${mechanism.name} (${formatIterationVersion(mechanism.iteration)})`;
  const getPartInstanceLabel = (partInstance: BootstrapPayload["partInstances"][number]) =>
    getTaskPartInstanceLabel(partInstance, partDefinitionsById);
  const disciplineText = editableTask.workTypeId
    ? availableDisciplines.find((discipline) => discipline.id === editableTask.workTypeId)?.name ??
      "Not set"
    : "Not set";
  const disciplineAccentColor = editableTask.workTypeId
    ? getTaskDisciplineColor(editableTask.workTypeId, workTypesById)
    : null;
  const disciplinePillStyle = {
    "--task-detail-pill-accent": disciplineAccentColor ?? undefined,
  } as CSSProperties;
  const getDisciplineOptionToneClassName = (option: { id: string }) =>
    getWorkspaceFilterToneClassName(option.id);
  const disciplinePillClassName = "pill task-detail-discipline-pill";
  const mechanismRows = editableTask.mechanismIds.flatMap(id => {
    const mechanism = mechanismsById[id];
    return mechanism ? [{ id, label: getMechanismLabel(mechanism) }] : [];
  });
  const partRows = editableTask.partInstanceIds.flatMap(id => {
    const part = partInstancesById[id];
    return part ? [{ id, label: getPartInstanceLabel(part) }] : [];
  });
  const handleDisciplineChange = (selection: string[]) => {
    setTaskDraft?.((current) => ({
      ...current,
      workTypeId: selection[0] ?? "",
    }));
    setEditingField(null);
  };

  const handleStartDateChange = (milestone: ChangeEvent<HTMLInputElement>) => {
    setTaskDraft?.((current) => ({ ...current, startDate: milestone.target.value }));
    setEditingField(null);
  };

  function linkedTargets(field: "mechanismIds" | "partInstanceIds") {
    return {
      add(id: string) {
        if (!id) return;
        setTaskDraft?.(current => current[field].includes(id)
          ? current
          : normalizeTaskTargetPayload(current, bootstrap, { ...current, [field]: [...current[field], id] }));
      },
      remove(id: string) {
        setTaskDraft?.(current => field === "mechanismIds"
          ? removeTaskMechanism(current, id, partInstancesById)
          : { ...current, partInstanceIds: current.partInstanceIds.filter(item => item !== id) });
      },
    };
  }

  return {
    availableDisciplines,
    disciplinePillClassName,
    disciplinePillStyle,
    disciplineText,
    editableTask,
    getDisciplineOptionToneClassName,
    handleDisciplineChange,
    handleStartDateChange,
    mechanisms: linkedTargets("mechanismIds"),
    parts: linkedTargets("partInstanceIds"),
    mechanismRows,
    partRows,
    projectMechanisms,
    projectPartInstances,
    getPartInstanceLabel,
  };
}
