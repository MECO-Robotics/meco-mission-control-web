import type { WorkspaceToastDismissReason } from "@/features/workspace/workspaceToastQueue";
import { WorkspaceToastStack, type WorkspaceToastStackItem } from "../WorkspaceStatusToast";
import { lazy, Suspense, useEffect, type ComponentType } from "react";
import type { ViewTab } from "@/lib/workspaceNavigation";
import { WorkspaceViewPrototype } from "./WorkspaceViewPrototype";
import type { WorkspaceContentPanelsViewProps } from "./workspaceContentPanelsViewTypes";

const loadSection = <T extends object>(
  importer: () => Promise<T>,
  name: keyof T,
) => importer().then((module) => ({ default: module[name] as ComponentType<WorkspaceContentPanelsViewProps> }));
const loadHome = () => loadSection(() => import("./overview/WorkspaceOverviewSections"), "WorkspaceHomeSection");
const loadRisks = () => loadSection(() => import("./sections/WorkspaceRisksSection"), "WorkspaceRisksSection");
const loadDocuments = () => loadSection(() => import("./sections/WorkspaceDocumentsSection"), "WorkspaceDocumentsSection");
const loadTasks = () => loadSection(() => import("./sections/WorkspaceTaskSection"), "WorkspaceTaskSection");
const loadWorklogs = () => loadSection(() => import("./sections/WorkspaceWorklogsSection"), "WorkspaceWorklogsSection");
const loadInventory = () => loadSection(() => import("./sections/WorkspaceInventorySection"), "WorkspaceInventorySection");
const loadCad = () => loadSection(() => import("./sections/WorkspaceCadSection"), "WorkspaceCadSection");
const loadSubsystems = () => loadSection(() => import("./sections/WorkspaceSubsystemsSection"), "WorkspaceSubsystemsSection");
const loadRoster = () => loadSection(() => import("./sections/WorkspaceRosterSection"), "WorkspaceRosterSection");
const loadTeams = () => loadSection(() => import("./sections/WorkspaceTeamsSection"), "WorkspaceTeamsSection");
const loadHelp = () => loadSection(() => import("./sections/WorkspaceHelpSection"), "WorkspaceHelpSection");

const WorkspaceHomeSection = lazy(loadHome);
const WorkspaceRisksSection = lazy(loadRisks);
const WorkspaceDocumentsSection = lazy(loadDocuments);
const WorkspaceTaskSection = lazy(loadTasks);
const WorkspaceWorklogsSection = lazy(loadWorklogs);
const WorkspaceInventorySection = lazy(loadInventory);
const WorkspaceCadSection = lazy(loadCad);
const WorkspaceSubsystemsSection = lazy(loadSubsystems);
const WorkspaceRosterSection = lazy(loadRoster);
const WorkspaceTeamsSection = lazy(loadTeams);
const WorkspaceHelpSection = lazy(loadHelp);

const sectionLoaders: Record<ViewTab, () => Promise<unknown>> = {
  home: loadHome,
  risks: loadRisks,
  documents: loadDocuments,
  tasks: loadTasks,
  worklogs: loadWorklogs,
  inventory: loadInventory,
  cad: loadCad,
  subsystems: loadSubsystems,
  roster: loadRoster,
  teams: loadTeams,
  help: loadHelp,
};

function WorkspacePanel({ props }: { props: WorkspaceContentPanelsViewProps }) {
  const Section = {
    home: WorkspaceHomeSection,
    risks: WorkspaceRisksSection,
    documents: WorkspaceDocumentsSection,
    tasks: WorkspaceTaskSection,
    worklogs: WorkspaceWorklogsSection,
    inventory: WorkspaceInventorySection,
    cad: WorkspaceCadSection,
    subsystems: WorkspaceSubsystemsSection,
    roster: WorkspaceRosterSection,
    teams: WorkspaceTeamsSection,
    help: WorkspaceHelpSection,
  }[props.activeTab];

  return <Section {...props} />;
}

export function WorkspaceContentPanelsView(props: WorkspaceContentPanelsViewProps) {
  useEffect(() => {
    const preload = () => {
      void Promise.all(Object.values(sectionLoaders).map((load) => load())).catch(() => undefined);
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
          className="workspace-loading-active-view"
        />
      }>
        <WorkspacePanel props={props} />
      </Suspense>
    </div>
  );
}
