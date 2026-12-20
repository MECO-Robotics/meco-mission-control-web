import type { Dispatch, SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { TaskDetailsDependenciesSection } from "./TaskDetailsDependenciesSection";

interface TaskDetailsDependencyBlockersSectionProps {
  activeTask: TaskRecord;
  bootstrap: BootstrapPayload;
  canInlineEdit: boolean;
  taskRisks: BootstrapPayload["risks"];
  setTaskDraft?: Dispatch<SetStateAction<TaskPayload>>;
  taskDraft?: TaskPayload;
}

export function TaskDetailsDependencyBlockersSection({
  activeTask,
  bootstrap,
  canInlineEdit,
  taskRisks,
  setTaskDraft,
  taskDraft,
}: TaskDetailsDependencyBlockersSectionProps) {
  return (
    <div className="field modal-wide task-detail-list-shell">
      <TaskDetailsDependenciesSection
        activeTask={activeTask}
        bootstrap={bootstrap}
        canInlineEdit={canInlineEdit}
        taskDraft={taskDraft}
        setTaskDraft={setTaskDraft}
      />
      {taskRisks.length > 0 && <section aria-label="Other linked risks" className="task-details-risk-links">
        <h4>Other linked risks</h4>
        <ul>{taskRisks.map((risk) => (
          <li key={risk.id}><strong>{risk.title}</strong> · {risk.severity} · {risk.status}</li>
        ))}</ul>
      </section>}
    </div>
  );
}
