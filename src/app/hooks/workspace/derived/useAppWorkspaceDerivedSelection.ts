import { useMemo } from "react";

import { resolveSignedInMemberForSessionUser } from "@/lib/appUtils/common";
import { scopeBootstrapBySelection } from "@/app/state/workspaceBootstrapScope";
import type { AppWorkspaceState } from "@/app/hooks/useAppWorkspaceState";

export function useAppWorkspaceDerivedSelection(state: AppWorkspaceState) {
  const { bootstrap, selectedProjectId, selectedSeasonId, sessionUser } = state;

  const projectsInSelectedSeason = useMemo(() => {
    if (!selectedSeasonId) {
      return bootstrap.projects;
    }

    return bootstrap.projects.filter((project) => project.seasonId === selectedSeasonId);
  }, [bootstrap.projects, selectedSeasonId]);

  const scopedBootstrap = useMemo(
    () => scopeBootstrapBySelection(bootstrap, selectedSeasonId, selectedProjectId),
    [bootstrap, selectedProjectId, selectedSeasonId],
  );

  const signedInMember = useMemo(
    () => resolveSignedInMemberForSessionUser(scopedBootstrap.members, sessionUser),
    [scopedBootstrap.members, sessionUser],
  );

  const selectedProject = useMemo(
    () =>
      projectsInSelectedSeason.find((project) => project.id === selectedProjectId) ?? null,
    [projectsInSelectedSeason, selectedProjectId],
  );

  const selectedProjectType = selectedProject?.projectType ?? null;
  const isAllProjectsView = selectedProjectId === null;
  const isNonRobotProject =
    selectedProjectType !== null && selectedProjectType !== "robot";

  return {
    isAllProjectsView,
    isNonRobotProject,
    projectsInSelectedSeason,
    scopedBootstrap,
    selectedProject,
    selectedProjectType,
    signedInMember,
  };
}

export type AppWorkspaceDerivedSelection = ReturnType<
  typeof useAppWorkspaceDerivedSelection
>;
