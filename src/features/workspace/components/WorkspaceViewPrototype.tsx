import { workspaceViewRoutes, type WorkspaceViewSelection } from "./workspaceViewRoutes";

export function WorkspaceViewPrototype(selection: WorkspaceViewSelection) {
  const { Prototype } = workspaceViewRoutes[selection.activeTab];

  return (
    <div className="workspace-view-prototype">
      <span className="workspace-shell-loading-copy" role="status">Loading workspace view</span>
      <Prototype {...selection} />
    </div>
  );
}
