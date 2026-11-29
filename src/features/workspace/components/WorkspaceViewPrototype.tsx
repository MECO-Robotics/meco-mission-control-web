import { workspaceViewRoutes, type WorkspaceViewSelection } from "./workspaceViewRoutes";

export function WorkspaceViewPrototype({
  className,
  ...selection
}: WorkspaceViewSelection & { className?: string }) {
  const { Prototype } = workspaceViewRoutes[selection.activeTab];

  return (
    <div className={className ? "workspace-view-prototype " + className : "workspace-view-prototype"}>
      <span className="workspace-shell-loading-copy" role="status">Loading workspace view</span>
      <Prototype {...selection} />
    </div>
  );
}
