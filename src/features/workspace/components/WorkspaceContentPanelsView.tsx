import type { WorkspaceToastDismissReason } from "@/features/workspace/workspaceToastQueue";
import { WorkspaceToastStack, type WorkspaceToastStackItem } from "../WorkspaceStatusToast";
import { Suspense, useEffect } from "react";
import { workspaceViewRoutes } from "./workspaceViewRoutes";
import { WorkspaceViewPrototype } from "./WorkspaceViewPrototype";
import type { WorkspaceContentPanelsViewProps } from "./workspaceContentPanelsViewTypes";

export function WorkspaceContentPanelsView(props: WorkspaceContentPanelsViewProps) {
  useEffect(() => {
    const preload = () => {
      void Promise.all(Object.values(workspaceViewRoutes).map(({ load }) => load())).catch(() => undefined);
    };
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    let cancelPreload: () => void;
    if (idleWindow.requestIdleCallback) {
      const idleHandle = idleWindow.requestIdleCallback(preload, { timeout: 2500 });
      cancelPreload = () => idleWindow.cancelIdleCallback?.(idleHandle);
    } else {
      const timeoutHandle = globalThis.setTimeout(preload, 1200);
      cancelPreload = () => globalThis.clearTimeout(timeoutHandle);
    }
    return cancelPreload;
  }, []);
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
          className="workspace-loading-active-view"
        />
      }>
        <Section {...props} />
      </Suspense>
    </div>
  );
}
