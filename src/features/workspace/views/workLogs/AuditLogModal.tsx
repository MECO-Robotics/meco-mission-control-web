import { ModalDialog } from "@/components/ModalDialog";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import type { MembersById, SubsystemsById } from "@/features/workspace/shared/model/workspaceTypes";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { useWorkLogsViewState } from "./workLogsViewState";
import { WorkLogsActivitySection } from "./WorkLogsActivitySection";
import { WorkLogsActivityToolbar } from "./WorkLogsActivityToolbar";
import "./auditLogModal.css";

export function AuditLogModal({
  activePersonFilter,
  bootstrap,
  membersById,
  onClose,
  openEditTaskModal,
  subsystemsById,
}: {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  membersById: MembersById;
  onClose: () => void;
  openEditTaskModal: (task: TaskRecord) => void;
  subsystemsById: SubsystemsById;
}) {
  const state = useWorkLogsViewState({ activePersonFilter, bootstrap, membersById, subsystemsById });

  return (
    <ModalDialog className="modal-scrim audit-log-dialog" label="Audit log" onClose={onClose} dismissOnBackdrop>
      <section className="modal-card audit-log-modal-card">
        <div className="panel-header compact-header">
          <h2>Audit log</h2>
          <button aria-label="Close audit log" className="secondary-action" onClick={onClose} type="button">Close</button>
        </div>
        <WorkLogsActivityToolbar
          activitySortMode={state.activitySortMode}
          activitySortDirection={state.activitySortDirection}
          search={state.search}
          setActivitySortMode={state.setActivitySortMode}
          setActivitySortDirection={state.setActivitySortDirection}
          setSearch={state.setSearch}
        />
        <WorkLogsActivitySection
          actions={state.activityActions}
          activityPagination={state.activityPagination}
          membersById={membersById}
          openEditTaskModal={openEditTaskModal}
          subsystemsById={subsystemsById}
          taskById={state.taskById}
        />
      </section>
    </ModalDialog>
  );
}
