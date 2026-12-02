/// <reference types="jest" />

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AppSidebarScopeMenuPopup } from "@/components/layout/AppSidebarScopeMenuPopup";
import type { SeasonRecord } from "@/types/recordsOrganization";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const seasons: SeasonRecord[] = [
  {
    id: "season-2026",
    teamId: "team-1",
    name: "2026 Season",
    type: "season",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
  },
  {
    id: "season-2027",
    teamId: "team-1",
    name: "2027 Season",
    type: "season",
    startDate: "2027-01-01",
    endDate: "2027-12-31",
  },
];

describe("AppSidebarScopeMenuPopup", () => {
  it("renders season choices with the selected season marked", () => {
    const markup = renderToStaticMarkup(
      React.createElement(AppSidebarScopeMenuPopup, {
        onSelectSeason: jest.fn(),
        onSelectProject: jest.fn(),
        projects: [],
        selectedProjectId: null,
        onCreateSeason: jest.fn(),
        seasons,
        selectedSeasonId: "season-2026",
      }),
    );

    expect(markup).toContain('aria-label="Select season or project"');
    expect(markup).toContain('aria-label="Seasons"');
    expect(markup).toContain("All seasons");
    expect(markup).toContain("2026 Season");
    expect(markup).toContain("2027 Season");
    expect(markup).toContain("Create new season");
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).not.toContain("Projects");
    expect(markup).not.toContain("All projects");
  });

  it("offers season projects including non-robot projects and keeps the existing selection", () => {
    const markup = renderToStaticMarkup(
      React.createElement(AppSidebarScopeMenuPopup, {
        onSelectSeason: jest.fn(),
        onSelectProject: jest.fn(),
        onCreateSeason: jest.fn(),
        projects: [{ id: "outreach", name: "Outreach", projectType: "outreach", seasonId: "season-2026", description: "", status: "active" }],
        selectedProjectId: "outreach",
        seasons,
        selectedSeasonId: "season-2026",
      }),
    );

    expect(markup).toContain('<option value="">All projects</option>');
    expect(markup).toContain('<option value="outreach" selected="">Outreach</option>');
  });

  it("keeps season creation available when no seasons exist", () => {
    const markup = renderToStaticMarkup(
      React.createElement(AppSidebarScopeMenuPopup, {
        onSelectSeason: jest.fn(),
        onSelectProject: jest.fn(),
        projects: [],
        selectedProjectId: null,
        onCreateSeason: jest.fn(),
        seasons: [],
        selectedSeasonId: null,
      }),
    );

    expect(markup).toContain("All seasons");
    expect(markup).toContain("Create new season");
    expect(markup).not.toContain("2026 Season");
  });
});
