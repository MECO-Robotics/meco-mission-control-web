import { TaskHelp } from "../modals/task/TaskHelp";
import { useEffect, useState } from "react";
import { TaskTimer } from "../modals/task/TaskTimer";
import { TaskDetailsModal } from "../modals/TaskDetailsModalContent";
import { TaskEditorModal } from "../modals/TaskEditorModalContent";
import type { WorkspaceModalHostViewProps } from "./workspaceModalHostViewTypes";

export function WorkspaceTaskModalsSection(props: WorkspaceModalHostViewProps) {
  const editor = props.taskEditor;
  const [advancedSectionOpen, setAdvancedSectionOpen] = useState(false);
  const modalTaskId = editor.activeTimelineTaskDetail?.id ?? editor.activeTask?.id ?? null;

  useEffect(() => {
    setAdvancedSectionOpen(false);
  }, [modalTaskId]);

  if (!editor.activeTimelineTaskDetail && !editor.taskModalMode) {
    return null;
  }

  return (
    <>
      {editor.activeTimelineTaskDetail ? (
        <TaskDetailsModal
          activeTask={editor.activeTimelineTaskDetail}
          bootstrap={props.bootstrap}
          closeTaskDetailsModal={editor.closeTimelineTaskDetailsModal}
          advancedSectionOpen={advancedSectionOpen}
          onEditTask={editor.openEditTaskModal}
          beforeFooterContent={props.canAskForHelp && <TaskHelp
            key={JSON.stringify([props.signedInMemberId, modalTaskId])} task={editor.activeTimelineTaskDetail}
            bootstrap={props.bootstrap} onCreate={props.handleCreateRisk}
            memberId={props.signedInMemberId} onResolve={id => props.handleUpdateRisk(id, { status: "resolved" })} />}
          footerActions={props.workTimerKey && <TaskTimer key={props.workTimerKey}
            storageKey={props.workTimerKey} task={editor.activeTimelineTaskDetail}
            tasks={props.bootstrap.tasks} onReview={props.openCreateWorkLogModal} />}
          onLogWork={props.openCreateWorkLogModal}
          onSubmitQa={props.canCreateQaReport ? props.openCreateQaReportModal : undefined}
          onRequestQa={props.requestTaskQa}
          signedInMemberId={props.signedInMemberId}
          acknowledgedQaTaskIds={props.requestedQaTaskIds}
          setAdvancedSectionOpen={setAdvancedSectionOpen}
        />
      ) : null}

      {editor.taskModalMode ? (
        <TaskEditorModal
          {...editor}
          taskModalMode={editor.taskModalMode}
          bootstrap={props.bootstrap}
          advancedSectionOpen={advancedSectionOpen}
          requestPhotoUpload={props.requestPhotoUpload}
          openTaskDetailsModal={editor.openTimelineTaskDetailsModal}
          onTaskEditCanceled={props.onTaskEditCanceled}
          setAdvancedSectionOpen={setAdvancedSectionOpen}
          showCreateTypeToggle={editor.showTimelineCreateToggleInTaskModal}
          onSwitchCreateTypeToMilestone={editor.switchTaskCreateToMilestone}
        />
      ) : null}
    </>
  );
}
