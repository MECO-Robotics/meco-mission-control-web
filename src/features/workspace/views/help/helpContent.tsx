import { type ReactNode } from "react";
import { CAD_SOURCE_MODEL_DOCS } from "@/features/workspace/shared/model/cadSourceModel";

export interface HelpLink {
  href: string;
  label: string;
}

export type HelpItem = string | HelpLink;

export interface HelpSection {
  items: HelpItem[];
  title: string;
}

export interface HelpTutorialStep {
  title: string;
  summary: string;
  actions: string[];
  cue: string;
}

export interface InteractiveTutorialChapter {
  id: string;
  title: string;
  summary: string;
  completed?: boolean;
}

export const HELP_SECTIONS: HelpSection[] = [
  { title: "Find your work", items: ["**Today** brings priority work, the calendar, and needs attention together. Filter attention to **Needs review** for approvals and follow-up.", "**Work → Kanban** is the execution queue. Use My work, Blocked, or Waiting for QA; open a task to update it, log work, or submit QA.", "**Work → Schedule** is the full timeline. Milestone readiness and results stay with the milestone.", "**Work → Work logs** contains searchable work logs. The sidebar settings menu opens the audit log. **Resources → Results** brings QA and milestone reports together. **Risks** keeps the complete risk register."] },
  { title: "Resources and structure", items: ["**Shop** groups Materials, Tools and Purchases. Find Parts and Documents under **Robot**.", "Manufacturing uses a **Process** filter for CNC, 3D print, and fabrication. Approval and QA steps remain with each job.", "Open a part definition to inspect or edit its installed instances. Use **Needs mapping** to find unallocated definitions.", "**Structure** owns robot subsystems and mechanisms; open **Import CAD** from there for STEP and Onshape workflows.", { label: "Robot Configuration source model docs", href: CAD_SOURCE_MODEL_DOCS.robotConfiguration }, "Non-robot projects use **Documents** and workflow **Structure**, with clear labels for the selected project."] },
  { title: "Quick entry", items: ["Open **Checklist or photo entry** in a task. Paste one step per line or scan a printed list. Review the title and steps before saving.", "In **Shop → Purchases**, use the plus menu to scan a packing slip. Confirm each delivery and location. Photos are read on this device.", "Use the plus menu in **Work → Work logs** to draft a daily recap from filtered entries."] },
  { title: "People and teams", items: ["**Team → People** combines roster, membership, attendance, and assigned task access. Here today and Available now are different filters.", "Open **Team → Teams** to manage task-owning disciplines, their project applicability and members, and compare derived open, blocked, overdue, remaining-hour, and capacity metrics.", "Open a person to maintain their details and use **Assign work** to start a task for them. Use the separate person filter to scope workspace views."] },
  { title: "Scope and navigation", items: ["Choose the season and project from the sidebar selector. You can also choose a robot in **Robot Configuration**. Robot-only views require a robot project.", "Expand a sidebar group to see its views. No page requires a swipe or hover to find it.", "Use Back to return to the previous destination. Choose secondary destinations from the sidebar subitems.", "If a collection looks empty, check project, person, and local filters before adding duplicate records."] },
  { title: "Local demo and tutorials", items: ["Demo edits stay in this browser tab and are **never synced**, including after sign-in.", "Reload keeps demo edits. **Reset demo** restores examples; closing the tab ends its local storage lifetime.", "Tutorials use a separate local copy. Ending or reloading a tutorial discards its edits and restores your previous workspace.", "STEP processing and Onshape connections need a signed-in workspace. Robot maps, parts, and materials can be edited locally."] },
  { title: "Editing and account", items: ["Open a row or card for details. Short create and submit actions use dialogs; larger details retain their surrounding context.", "Save or cancel before leaving an edit. If a save fails, keep your draft and follow the error message before retrying.", "Account controls contain theme, refresh, and sign-in or sign-out. If your session expires, sign in again before retrying a write."] },
];

export const HELP_TUTORIAL_STEPS: HelpTutorialStep[] = [
  { title: "Choose your workspace", summary: "Confirm season and project before entering data.", actions: ["Choose a season from the sidebar selector.", "Select a project from the same sidebar menu."], cue: "Scope determines which resources are available." },
  { title: "Find and update work", summary: "Kanban shows your work queue.", actions: ["Choose Work, then Kanban.", "Open a task and inspect its status, blockers, and logs.", "Choose Schedule to see the full timeline. Use Today for the calendar."], cue: "Views have visible labels; filters narrow their contents." },
  { title: "Review and record results", summary: "Reports belong to the work they describe.", actions: ["Use Waiting for QA in Kanban.", "Submit QA from a task detail.", "Record a result from milestone details.", "Find past reports under Work → Results."], cue: "Creation starts with the correct task or milestone selected." },
  { title: "Manage resources", summary: "Review parts and robot structure together.", actions: ["Open Robot and choose Parts.", "Inspect a part and its installed instances.", "Open Structure to work with subsystems and mechanisms."], cue: "CNC, 3D print, and fabrication are process filters." },
  { title: "Assign people", summary: "Team combines presence, load, and membership.", actions: ["Choose Team → People.", "Compare Here today with Available now.", "Assign work to a teammate or review member workload."], cue: "Presence does not necessarily mean spare capacity." },
];

export function getHelpItemText(item: HelpItem) {
  return typeof item === "string" ? item : item.label;
}

export function renderHelpItem(item: HelpItem): ReactNode {
  if (typeof item !== "string") {
    return (
      <a href={item.href} rel="noreferrer" target="_blank">
        {item.label}
      </a>
    );
  }

  const parts = item.split("**");
  if (parts.length === 1) {
    return item;
  }

  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <strong key={`strong-${index}`}>{part}</strong>
    ) : (
      <span key={`text-${index}`}>{part}</span>
    ),
  );
}
