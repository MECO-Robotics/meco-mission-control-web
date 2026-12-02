import type {
  InteractiveTutorialChapter,
  InteractiveTutorialStep,
} from "@/app/interactiveTutorial/interactiveTutorialTypes";

const outreachSteps = [
  {
    id: "outreach-workflow-view",
    title: "Open Workflow",
    instruction: "Choose Structure to view the outreach workflow.",
    selector: '[data-tutorial-target="sidebar-view-resources-structure"]',
  },
  {
    id: "workflow-edit",
    title: "Edit a workflow row",
    instruction: "Click a workflow row to open the edit modal.",
    selector: '[data-tutorial-target="edit-workflow-row"]',
  },
  {
    id: "inventory-materials",
    title: "Open Documents",
    instruction: "Choose Documents in the sidebar.",
    selector: '[data-tutorial-target="sidebar-view-resources-documents"]',
  },
  {
    id: "create-document",
    title: "Add a dummy document",
    instruction: "Use Add and save one document artifact.",
    selector: '[data-tutorial-target="create-document-button"]',
  },
  {
    id: "help-tab",
    title: "Finish on Help",
    instruction: "Open Help to complete the tutorial.",
    selector: 'button[aria-label="Help"]',
  },
] satisfies InteractiveTutorialStep[];

export const outreachChapter = {
  id: "outreach",
  title: "Chapter 3: Outreach Workflow",
  summary: "Edit the tutorial Outreach workflow and add a document.",
  preferredProjectType: "outreach",
  steps: outreachSteps,
} satisfies InteractiveTutorialChapter;
