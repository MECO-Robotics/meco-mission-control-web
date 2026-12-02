/// <reference types="jest" />

import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AppSidebarPopups } from "@/components/layout/AppSidebarPopups";
import type { SeasonRecord } from "@/types/recordsOrganization";
import sidebarCatalog from "@/components/layout/sidebar/sidebarItems.json";

import { renderSidebar, signedInUser } from "./AppSidebar.testUtils";

describe("AppSidebar season selector", () => {
  const seasons: SeasonRecord[] = [
    {
      id: "season-1",
      teamId: "team-1",
      name: "2026 Season",
      type: "season",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    },
    {
      id: "season-2",
      teamId: "team-1",
      name: "2027 Season",
      type: "season",
      startDate: "2027-01-01",
      endDate: "2027-12-31",
    },
  ];

  it("renders the selected season control below the profile switch", () => {
    const markup = renderSidebar(
      [
        {
          value: "tasks",
          label: "Tasks",
          icon: React.createElement("span"),
          count: 4,
        },
      ],
      "tasks",
      { seasons, selectedSeasonId: "season-1", sessionUser: signedInUser },
    );
    const profileIndex = markup.indexOf("sidebar-quick-action-profile");
    const scopeIndex = markup.indexOf("sidebar-scope-trigger");

    expect(profileIndex).toBeLessThan(scopeIndex);
    expect(markup).toContain('aria-label="Season: 2026 Season. Project: All projects"');
    expect(markup).toContain('data-tutorial-target="season-select"');
  });

  it("renders only season choices, all seasons, and the create action", () => {
    const markup = renderToStaticMarkup(
      React.createElement(AppSidebarPopups, {
        isOpen: true,
        onSelectSeason: jest.fn(),
        onSelectProject: jest.fn(),
        projects: [],
        selectedProjectId: null,
        onCreateSeason: jest.fn(),
        popupRef: React.createRef<HTMLDivElement>(),
        popupTop: 0,
        seasons,
        selectedSeasonId: "season-1",
      }),
    );

    expect(markup).toContain('aria-label="Select season or project"');
    expect(markup).toContain('aria-label="Seasons"');
    expect(markup).toContain("All seasons");
    expect(markup).toContain("2026 Season");
    expect(markup).toContain("2027 Season");
    expect(markup).toContain("Create new season");
    expect(markup).not.toContain("Projects");
    expect(markup).not.toContain("All projects");
    expect(markup).not.toContain("Robot");
  });

  it("keeps the selector compact and removes retired two-panel styles", () => {
    const css = readFileSync("src/app/styles/shell/sidebar/sidebar-scope.css", "utf8");
    const markup = renderSidebar([], "tasks", { sessionUser: signedInUser });

    expect(markup).toContain("sidebar-scope-trigger");
    expect(markup).toContain('width="13"');
    expect(markup).toContain("sidebar-scope-trigger-caret");
    expect(markup).toContain("lucide-chevron-right");
    expect(css).toMatch(
      /\.sidebar-scope-trigger\s*\{[^}]*min-height:\s*2\.15rem;[^}]*padding:\s*0\.38rem 0\.45rem;/,
    );
    expect(css).toMatch(
      /\.sidebar-scope-trigger-line\s*\{[^}]*font-size:\s*0\.78rem;[^}]*font-weight:\s*760;/,
    );
    expect(css).not.toContain("sidebar-scope-kind-panel");
    expect(css).not.toContain("sidebar-scope-option-caret");
    expect(sidebarCatalog.some((item) => item.id === "scope-panels")).toBe(false);
  });
});
