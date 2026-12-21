import { PhotoTextField } from "../../../../shared/media/PhotoTextField";
import type { TaskDetailsSectionProps } from "../../taskModalTypes";
import { TaskDetailsOverviewAssignedField } from "./TaskDetailsOverviewAssignedField";
import { TaskDetailsOverviewPersonField } from "./TaskDetailsOverviewPersonField";
import { TaskDetailsOverviewPriorityField } from "./TaskDetailsOverviewPriorityField";
import { TaskDetailsOverviewTargetField } from "./TaskDetailsOverviewTargetField";
import { TaskDetailsOverviewSummaryField } from "./TaskDetailsOverviewSummaryField";
import { useTaskDetailsOverviewModel } from "./useTaskDetailsOverviewModel";

export function TaskDetailsOverviewSectionView(props: TaskDetailsSectionProps) {
  const {
    activeTask, taskDraft, setTaskDraft,
    canInlineEdit,
    editingField,
    openTaskEditModal,
    setEditingField,
  } = props;
  const model = useTaskDetailsOverviewModel(props);
  const fieldProps = {
    canInlineEdit,
    editingField,
    model,
    openTaskEditModal,
    setEditingField,
  };

  return (
    <>
      <TaskDetailsOverviewSummaryField activeSummary={activeTask.summary} {...fieldProps} />
      {taskDraft && setTaskDraft ? (
        <details className="modal-wide" key={taskDraft.projectId} open={Boolean(activeTask.checklistItems?.length)}>
          <summary>{taskDraft.checklistItems.length ? "Checklist" : "Checklist or photo entry"}</summary>
          <label className="field">Steps (one per line)
            <textarea rows={3} value={taskDraft.checklistItems.join("\n")} onChange={event => {
              const checklistItems = event.target.value.split("\n");
              setTaskDraft(current => ({ ...current, checklistItems }));
            }} />
          </label>
          {!taskDraft.checklistItems.some(line => line.trim()) && (
            <PhotoTextField label="Whiteboard or printed list">{text => {
              const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
              if (!lines.length) return <p role="status">No steps found. Enter them above.</p>;
              const needsTitle = !taskDraft.title.trim();
              return <>
                {needsTitle && <label className="field">Use one line as the task title
                  <select value="" onChange={event => {
                    const title = event.target.value;
                    setTaskDraft(current => ({ ...current, title }));
                  }}>
                    <option value="">Choose a line…</option>
                    {lines.map((line, index) => <option key={index} value={line}>{line}</option>)}
                  </select>
                </label>}
                {(!needsTitle || lines.length > 1) && (
                  <button className="secondary-action" type="button" onClick={() => setTaskDraft(current => ({
                    ...current, title: needsTitle ? lines[0] : current.title, checklistItems: needsTitle ? lines.slice(1) : lines,
                  }))}>{needsTitle ? "Use first line as title and rest as steps" : "Use all lines as steps"}</button>
                )}
              </>;
            }}</PhotoTextField>
          )}
        </details>
      ) : activeTask.checklistItems?.length ? (
        <section className="modal-wide">
          <h3>Checklist</h3>
          <ol>{activeTask.checklistItems.map((line, index) => <li key={index}>{line}</li>)}</ol>
        </section>
      ) : null}
      <div className="task-details-section-grid task-details-overview-grid modal-wide">
        <TaskDetailsOverviewPriorityField {...fieldProps} />
        <TaskDetailsOverviewTargetField {...fieldProps} />
        <TaskDetailsOverviewPersonField kind="owner" {...fieldProps} />
        <TaskDetailsOverviewAssignedField {...fieldProps} />
        <TaskDetailsOverviewPersonField kind="mentor" {...fieldProps} />
      </div>
    </>
  );
}
