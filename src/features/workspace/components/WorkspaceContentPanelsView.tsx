import type { WorkspaceToastDismissReason } from "@/features/workspace/workspaceToastQueue";
import { WorkspaceToastStack, type WorkspaceToastStackItem } from "../WorkspaceStatusToast";
import { Suspense } from "react";
import { workspaceViewRoutes } from "./workspaceViewRoutes";
import { WorkspaceViewPrototype } from "./WorkspaceViewPrototype";
import type { WorkspaceContentPanelsViewProps } from "./workspaceContentPanelsViewTypes";

export function WorkspaceContentPanelsView(props: WorkspaceContentPanelsViewProps) {
  const toastItems: WorkspaceToastStackItem[] = [
    ...props.taskEditNotices.map((notice) => ({
      message: notice.message,
      onDismiss: (reason: WorkspaceToastDismissReason) =>
        props.onDismissTaskEditNotice(notice.id, reason),
      title: notice.title,
      tone: notice.tone,
      id: notice.id,
    })),
    props.dataMessage
      ? {
          id: "workspace-data-message",
          message: props.dataMessage,
          onDismiss: props.onDismissDataMessage,
          title: "Error",
          tone: "error" as const,
        }
      : null,
  ].filter((item): item is WorkspaceToastStackItem => item !== null);
  const historyItems: WorkspaceToastStackItem[] = props.notificationHistory.map(
    (notice) => ({
      message: notice.message,
      onDismiss: () => props.onDismissNotificationHistoryItem(notice.id),
      title: notice.title,
      tone: notice.tone,
      id: notice.id,
    }),
  );
  if (props.isNotificationQueueOpen) {
    historyItems.unshift(...props.pendingRequests.map(({id, title, task}) => ({
      id, title, tone: "warning" as const,
      message: task.title, onOpen: () => props.onOpenRequest(task),
      showDismiss: false, onDismiss: () => {},
    })));
  }
  const shouldRenderToastStack =
    toastItems.length > 0 || props.isNotificationQueueOpen;

  const { Section } = workspaceViewRoutes[props.activeTab];

  return (
    <div
      className="dense-shell"
      style={{
        padding: 0,
        margin: 0,
        maxWidth: "none",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-start",
        alignItems: "stretch",
        minHeight: "100%",
      }}
    >
      {shouldRenderToastStack ? (
        <WorkspaceToastStack
          historyItems={historyItems}
          isHistoryOpen={props.isNotificationQueueOpen}
          items={toastItems}
        />
      ) : null}
      <Suspense fallback={
        <WorkspaceViewPrototype
          activeTab={props.activeTab}
          taskView={props.taskView}
          worklogsView={props.worklogsView}
          inventoryView={props.effectiveInventoryView}
          isNonRobotProject={props.isNonRobotProject}
        />
      }>
        <Section {...props} />
      </Suspense>
    </div>
  );
}
