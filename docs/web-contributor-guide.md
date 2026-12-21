# Web Contributor Guide

This guide orients contributors to the current Mission Control web app structure,
routing model, edit flows, API conventions, and styling boundaries. Use
`README.md` for setup commands and `docs/CURRENT_WEB_SPEC.md` for the current
product contract.

## Workspace Architecture

The web app is a React and Vite workspace client. `src/main.tsx` mounts the app,
while `src/app/App.tsx` and `src/app/` own top-level bootstrapping, auth state,
workspace hydration, routing state, modal state, and shell composition.

The main workspace controller code is split by responsibility:

- `src/app/hooks/` builds shared workspace state, derived models, auth lifecycle,
  and mutation actions.
- `src/app/shell/` renders the application frame, topbar, sidebar, status
  panels, and workspace chrome.
- `src/features/workspace/` contains user-facing workspace sections and views.
- `src/lib/` contains shared model helpers, API/auth utilities, navigation
  helpers, layout utilities, and domain-specific calculations.
- `src/types/` contains frontend contracts for platform payloads and workspace
  records.

The workspace model composes state once. Derived hooks return calculated values and view commands; loaders read the original state for requests and reconciliation. My View selection and its unlinked-account notice belong to the derived hook, so loader refreshes do not introduce a competing command implementation.

Keep view-specific business logic near the view that uses it. Promote helpers
into `src/lib/` only when they are reused across sections or represent a shared
contract.

Tutorial chapters target actionable destinations and controls. Sidebar section headings are labels, not tutorial steps. Pending interaction checks retain the latest context and callbacks across ordinary rerenders; changing steps or closing the tutorial cancels them.

Robot tasks use subsystem targets. For other project types the editor offers optional workstreams. Task creation and the browser workspace share title, optional summary and initial status checks in `taskTargets/commands.ts`.

Changing away from Robot Manufacturing prompts before discarding draft manufacturing details. The editor and outsourced purchase checks use `robotManufacturingProject` in `src/lib/taskDisciplines.ts`.

Task owners are students or leads active in the project season. Mentors can be assigned work and appear in the mentor picker. Assigning work from People chooses a project in the member's season when no project is selected. Changing projects retains eligible assignments.

The People directory groups and sorts the scoped roster in
`views/roster/rosterDirectoryViewModel.ts`. Availability uses team-wide records.
A student or lead with positive attendance today is available only if they have
no open assignment as owner or assignee and no work log today. The add and edit
dialogs share `RosterPersonFields`. The add dialog owns reactivation and looks
up inactive members in the full roster.

Teams keeps filter and save state in `TeamsView`. The editor owns its season-scoped draft. Cards and sorting share the workload and capacity calculations in `views/teams/teamWorkload.ts`. Use `includeSelectedOptions` for saved references that a scoped dropdown would otherwise prune.

Project scope, planning and local edits share dependency checks in `src/lib/taskDependencies.ts`. A missing hard prerequisite still blocks work. Editing starts with the full dependency list, including targets outside the current project.

Task target selection and normalization share `taskPartPlacement` in `src/lib/appUtils/taskTargets`. Installed placement takes precedence over intended placement. Deselecting a mechanism in a task also deselects its linked parts so saving cannot silently restore the selection.

Global work logs and QA reports start without a selected task. Only a task opened in the current scope can prefill the picker. Keep notes intact if the task disappears and require a valid selection before submission.

Escape in a populated topbar search clears only the query. In compact mode, Escape on the empty search closes it and returns focus to the search button.

Work logs match the displayed project and date, raw date, source reference, record type, participant, task, notes and subsystem. Work logs, Purchases, Parts, Materials and Tools use the same reset behavior as planning views. The filter menu clears view and column filters. The empty result action also clears the query. Parts returns to hiding archived definitions. Purchase column choices use the same labels as their filter predicates, including “Quantity not listed”.

Kanban and Schedule share task search across title, summary, checklist steps, project, subsystem, workstream, priority and status. Clearing menu filters keeps the query. Clearing from an empty result also removes the query. Keep workspace scope, sorting and grouping unchanged.

Task search reuses normalized text while the query is active. Replace changed task and label arrays so both views refresh their search text. Schedule computes bar positions and display details only for tasks in the current date range. Agenda and handoff inspection keep their own scope. Draw dependency arrows only when both endpoints are in the grid. Recalculate their positions after layout changes and keep collapsed summary bars clickable through the transparent label layer.

Kanban columns, schedule counts and status sorting follow `shared/task/taskStatusOrder.ts`. Completed and unrecorded tasks keep their status even with stale blocker flags. The board and milestone views share status labels except for the expanded QA label. The status icon derives a default style from its signal when the caller has no underlying task.

For a confirmed title or summary edit, the task editor replaces the row in place and prepends its server audit entry. A matching predecessor lets the editor skip downloading the workspace. Person filters, pending workspace loads, ambiguous retries, audit gaps and changes that can affect other records retain the scoped workspace refresh.

A task creation retry in the same editor reuses the original POST and operation ID. Once the server acknowledges creation, the editor sends changes and dependencies through the same conditional PATCH used for an existing task. The initial dependency list is empty. After a lost PATCH response, retry the submitted edit before applying further changes, including reverts. Every dependency needs a target until explicitly removed. Conflicting additions require a refresh and review.

Milestone task matching evaluates requirement targets once and includes explicit schedule links. Custom requirements associate work without certifying readiness. Published task artifacts satisfy complete and QA-passed requirements. Part iterations come from the part definition.

## View And Tab Routing

User-facing navigation is defined around workspace sections instead of raw data
entities. The canonical navigation keys, labels, ordering, and availability
rules live under `src/lib/workspaceNavigation/`.

When adding or changing a destination:

1. Add the sidebar destination to `NAVIGATION_SUB_ITEMS` in
   `src/lib/workspaceNavigation/constants.ts`. Each row defines its ID, label,
   section, Lucide icon component, target and scope. Routing and sidebar selection use this catalog.
2. Add route-specific handling for nested screens or scope-dependent targets.
3. Wire the destination through the relevant section renderer in
   `src/features/workspace/components/sections/`.
4. Keep the view implementation under `src/features/workspace/views/`.
5. Add focused tests for enabled, disabled, redirected, and empty states when the
   route depends on selected season or project scope.

Prefer user-facing labels from `docs/CURRENT_WEB_SPEC.md` in copy and docs.
Route keys and tab IDs are implementation details unless a code reference is
needed.

Pair each workspace route with its loading prototype in the route map. Keep
prototype markup beside the view or subview it represents, and share table
tracks and responsive layouts with the live component where possible. Use
lightweight imports so the prototype can render while the view code loads.

## Workspace Topbar Contract

The shared app topbar is the only page header. Every destination keeps one
topbar with the active view title, the search bar, the controls area, the
view-owned custom controls slot, and the shared plus action. Keep the title
visible at every responsive width. The search bar may switch to its compact
icon state, but the title and plus action remain visible. Views must not render
a second navigation bar or add a title, eyebrow, subtitle, tagline, or
introductory header above their content. Do not add eyebrow copy to workspace
views unless the user explicitly asks for it. Keep operational screens free of
explanatory header paragraphs; put product instructions in Help or tutorial
content.

Every workspace view must use the standard shared topbar and its slots. New
view-local **Add**/**Create** buttons, floating add buttons, and alternate add
menus are prohibited unless the product spec explicitly requires a view-local
button. Put creation actions in `WorkspaceTopbarAddMenu` in the shared plus
slot. The shell fallback supplies the standard plus action where a view has no
specialized create action.

Apply this contract to every registered destination and every subview or mode,
including views that share a renderer. When auditing a shell or navigation
change, check all route owners and confirm each one still renders the shared
title, responsive search, controls/custom controls slot, and shared plus menu.

Do not add a view-local filter bar or a second row of controls. Add filters only
when explicitly required by the product spec, and place them in the shared
topbar search bar's action area alongside sorting. Put other view-specific
controls in the controls slot. Use `TopbarResponsiveSearch`, `WorkspaceTopbarControls`,
`WorkspaceSortMenu`/`CompactFilterMenu`, and `WorkspaceTopbarAddMenu` rather than
inline substitutes. Each control must act on the current view's data. If a
control does not apply to a destination, do not show a dead or decorative
placeholder.

Home dashboard exception (explicit user direction): the top-left Work and
pressure chart owns one Group by selector in its chart header. Team, individual,
project, subsystem, workstream and urgency group the same unfinished tasks and
active risks. Task pressure is highlighted inside workload stacks; risk counts
remain alongside them with separate drilldowns. Keep dashboard search,
project/person scope and creation actions in the shared shell. This exception
does not authorize a dashboard-wide local toolbar or additional page header.

Use `TopbarAction` for a text action that needs a shorter phone label. Keep its full accessible name and tooltip at every width.

Before changing view chrome, check `AppTopbar` and existing slot consumers. Add
view guidance to Help/tutorial content instead of duplicating it above the data.

## Modal And Edit Flows

Modal state is coordinated from the app shell so views can request an edit
intent without owning global overlay state. Existing flows use typed draft state,
selected IDs, and action callbacks passed down from app hooks into section and
view components.

Task-target selection and normalization live in `src/lib/appUtils/taskTargets/`.
New drafts and project changes share project defaults in `payloadDefaults.ts`.
Reselecting the current project keeps its targets. Switching projects clears
workstreams, mechanisms and parts, chooses the project's default subsystem for
robots, and retains only eligible work types and active responsible groups.
The task editor, schedule and home view resolve dependency labels through
`shared/task/taskTargeting.ts`. The dependency picker uses the
workspace snapshot when editing an existing task. New task drafts do not show
the picker.

For new edit flows:

- Keep draft creation and reset behavior explicit.
- Validate required fields before calling a mutation.
- Preserve cancel behavior and avoid mutating workspace arrays directly from a
  form component.
- Route creates, updates, and deletes through the existing app workspace action
  hooks when possible.
- Refresh or reconcile from the platform response after successful backend
  writes.
- Show unauthorized, validation, network, and rollback states in the initiating
  view or modal.

Work-log, QA and milestone-report actions share one editor lifecycle. Cancel and close remain available during saves, retaining dirty-draft confirmation. Opening or closing a report retires pending editor callbacks; a completed write may refresh its original workspace but cannot close or report an error in a newer draft. Bootstrap refreshes never initialize report drafts. Workspace publication and editor notifications have separate lifetime guards, so a retired editor refresh cannot clear or replace the newer editor’s error. Workspace loads return whether the latest applicable payload was reconciled; task success notices require that result. An acknowledged create closes even when refresh fails, leaving the workspace error visible and avoiding duplicate create retries.

Pseudo-state workflows, such as blocked or waiting-on-dependency task drops,
should open an edit intent with the relevant draft context instead of silently
changing fields that require user explanation.

## API Client Conventions

The frontend talks to the platform through `/api` by default. Local development
uses the Vite proxy target from `VITE_DEV_PROXY_TARGET`, while production nginx
serves static assets and proxies `/api/*` and `/health` to the platform service.

API and auth helpers live under `src/lib/auth/` and related bootstrap modules.
When adding a backend-backed feature:

- Implement or confirm the platform route and response shape first.
- Update frontend types in `src/types/`.
- Normalize the current transport shape once at the boundary; remove obsolete prototype adapters when replacing their consumers.
- Keep cookie credentials, in-memory CSRF handling, auth expiry handling, and
  no-store assumptions in shared request helpers. Never persist or replay a web
  bearer credential from browser-readable storage.
- Treat `401` as a session/auth state transition, not as a generic empty-data
  response.
- Add tests for empty payloads, scoped season/project payloads, unauthorized
  responses, and API failure states when the flow depends on them.

Material category IDs and their display order live in the platform repository’s
`src/domain/materialCategories.ts`. To add a category, edit that tuple and run
`npm run contracts:generate` in platform. Copy the tuple module and the generated
`contracts/platform/bootstrap/v1/contract.json` into each client’s
`contracts/platform/bootstrap/v1/` directory. The web editor and both clients’
filters read their choices from the mirrored tuple. A category with special
movement rules, such as `tool`, also needs its domain behavior specified.

`BootstrapPayload` currently supplies `reports`, `qaFindings`, `testResults`, and `testFindings` as separate collections, along with `qaRequests`. QA report payloads use the lowercase discriminator `reportType: "qa"`; do not assume a reports/reportFindings-only shape or uppercase QA discriminator. Any report collection consolidation requires an explicit coordinated contract change; this guidance does not imply a schema migration.

Do not duplicate platform validation rules in UI code except where immediate
client-side feedback improves the workflow. The platform remains the source of
truth for permissions, persistence, and schema validation.

## Ownership and styles

Follow [CONTRIBUTING.md](../CONTRIBUTING.md). Keep one clear owner and explicit dependencies; delete redundant representations and forwarding layers. Split or merge modules according to responsibility and reuse, without file-size quotas. Keep styles with the view or component whose cascade they control.

Before adding a UI element, inspect the shared UI components, existing view patterns, and design tokens for one that already provides the needed behavior and appearance. Compose or extend that owner; do not recreate an existing button, menu, control, layout, or interaction with view-local markup and styles. Add a new shared element only when the behavior is genuinely missing, and document its intended reuse.

Treat the current visual system as a hard constraint. Preserve established typography, spacing, surfaces, colors, controls, and responsive behavior; compose existing components and styles instead of introducing a new one-off look. Add a visual exception only when the product spec explicitly requires it. Use [color-theme.md](../color-theme.md) as the official definition of semantic theme tokens and visual exceptions; if a shared semantic role is missing, define it there and in the runtime theme rather than adding an undefined token or light-only fallback. Check light and dark modes, including empty and disabled states. Colored side borders on cards, list items, callouts, or alerts must stay at 1px or less.

Favor minimal UI: reuse existing elements and layouts, and minimize added surfaces. Do not wrap a viewport, canvas, or content region in an extra rounded, bordered, or filled container when the existing page structure already frames it. Add a surface only when it provides necessary grouping or interaction, and keep that surface visually restrained. Treat removed framing as intentional; do not restore it during follow-up styling unless the product spec explicitly calls for it.

Before implementing an additional feature, inspect and reuse the existing modules, components, and layouts that already own the relevant behavior. Extend a shared owner when the behavior is genuinely shared; keep domain-specific data and presentation at the view boundary. Do not rebuild an existing layout or interaction in parallel. For Kanban views, reuse `KanbanColumns`, `KanbanScrollFrame`, and their drag behavior, supplying view-specific columns and cards.

KanbanScrollFrame owns board overflow observation and scroll hints. Task-specific zoom and focus selection stay in TaskQueueBoardSection; its shell ref connects those behaviors to the same scrolling element. Kanban and the timeline share task filters and group by project, then by Team (the assigned responsible group, by default) or Subsystem. Work type has its own filter. The shared task filter menu distinguishes subsystem and workstream IDs. Select the versioned subsystem directly to filter by iteration. Repeated project names include the season. Tasks without a team stay in Unassigned team. Group by lives in the shared sort menu and is remembered during navigation. Subsystem mode uses workstreams for non-robot projects, shows multi-target tasks in each linked lane, and preserves unique status-column totals. Missing targets stay visible in unassigned/unavailable lanes. The grouping model owns lane membership, order, labels and accents; the board only renders those results. Every project and status count remains visible; do not truncate tasks before grouping. Card context uses each task’s project type, showing robot subsystems or non-robot workstreams on mixed boards. Cards show a full-width title, optional neutral context, structured blocker/help exceptions and a priority/date/assignee footer. Keep descriptions, logged hours and repeated project/discipline labels in task details or board grouping. Help indicators come from unresolved linked help risks, never work-log keywords.

For UI work, match existing dense Mission Control patterns. Use restrained
controls, stable dimensions, and predictable responsive behavior. Avoid adding
marketing-style sections or decorative surfaces to operational screens.

The app shell loads `src/app/App.css`; `AuthApp.css` shares the authentication leaves before workspace loading. Current home attention markup uses `workspaceConsolidation.css`. Keep CSS imports in cascade order, and remove retired selectors when replacing their owning markup. A class-name search alone does not prove a rule is unused: inspect generated class names, conditional states, media queries and shared selectors before deletion.

When changing styles:

- Check small and wide viewports.
- Confirm text does not overlap, clip, or resize controls unexpectedly.
- Preserve keyboard focus and hover states.
- Keep card usage for repeated items, dialogs, and framed tools.
- Prefer existing tokens, class patterns, and shared components before creating
  new styling conventions.
- Reset browser-default button surfaces when a table row is implemented as a
  button; use a transparent surface and inherited text so the browser does not
  introduce an unthemed gray panel. Use the paired semantic link tokens from
  `color-theme.md` for interactive text links and preserve a visible focus ring.

## Validation

The web repository has a budget of 28 automated scenarios. Jest allows 24
application cases, the Node runner allows three workflow cases, and the deployment
workflow runs one publish-and-rollback scenario. Parameterized rows count
individually. The application and workflow runners enforce their budgets on the
existing run.

Choose cases whose failure changes a release decision, such as an expired
session ending another user's session, duplicate writes after an uncertain
response, or a workspace that cannot be reopened. At the limit, replace a
lower-impact case and name the coverage being retired in the pull request.
Keep independently actionable failures in separate tests.

For code changes, run targeted tests first and then `npm run verify` before
handoff. For documentation-only changes, review the linked files and confirm all
changed paths are limited to docs or README files, including staged and
untracked files:

```bash
git status --short
git diff --name-only
git diff --cached --name-only
git diff --check
```

Use browser QA for visible UI changes, especially navigation, modal, drag/drop,
and responsive layout work.

Google Identity Services loading, local client-ID overrides and host checks live in `src/lib/auth/core/google.ts`. App hooks consume that owner and the shared `Window.google` declaration; failed script loads and synchronous policy/DOM setup failures share one cleanup path, allowing a later attempt to retry without duplicating an in-flight load.

Import feature owners directly instead of adding forwarding modules. When checking for dead code, distinguish runtime callers from tests and internal uses; an unused export alone does not establish that its implementation is unused. Authentication configuration is fetched by `src/app/hooks/auth/useAppAuthSessionConfig.ts`.

Bootstrap decoding preserves the platform's supplied identities, names, ordering and links. It does not invent seasons, standard projects or workstreams, merge same-category projects, or infer task workstreams from subsystem names. An empty bootstrap remains empty. Optional presentation defaults and current blocker/risk mappings remain at this boundary; local demo starts from the platform's public demo bootstrap.

Local demo part instances now also retain their supplied identities on reload, including multiple instances with the same definition and placement. Quantities and task, manufacturing and dependency references are preserved; the former read-time merge and partial link remapping are retired. Platform command-time consolidation is unchanged. No reset or migration command is required for current canonical snapshots; legacy synthesis/import is deliberately unsupported.

`RisksView` coordinates build-review charts, one risk/task queue and a selected-record inspector. Charts expose area bottlenecks and recorded deadline exposure; chart selections filter the shared queue and can be cleared in the shared topbar. Home shares the queue derivation and urgency rules for its Action Required preview. The severity board, repeated action-count lists and old Project health/estimated-hours dashboard are retired. Keep search/filter/sort controls in the shared topbar and Add risk in its plus menu. `riskViewModel` owns risk detail/create/edit/delete sessions and per-record write locks; selecting details permits quick changes while a full editor prevents competing changes to its risk. `riskRecordLinks` owns reference labels and explicit affected-task associations for attachments, inspector diagrams and chart attribution. Purchase references use purchase identity and its stored task link; manufacturing references use the identity of a task with manufacturing details. Missing references remain visibly unavailable, and mitigation work stays separate from affected work unless explicitly attached. Report-generated risks, modal validation, cancellation and persisted edits remain supported.

Risk writes belong to the editor session that started them. Closing, opening another risk or unmounting retires that session: a late success or failure cannot close a newer editor, replace its error, or clear its busy state. Save and delete share one pending guard; a current-session failure keeps its draft available for retry.

Inventory lists reuse locale-aware numeric comparators. Purchases sort once per data or sort change, then filter in that order. Parts groups instances by definition and looks up material names by ID. When filtering by subsystem and readiness, the same instance must satisfy both and any instance-specific search term.

Purchase search covers the item, procurement task, selected vendor, PO number and tracking number. The receipt summary shows identifiers even for read-only history. Search results remain subject to workspace and column filters.

Pending purchase saves combine commercial fields, optional `decision` and
optional `transition` in one record command so a refused transition cannot leave
an approved request behind. PATCH includes the item as opened in `expected`.
Review changed terms before retrying. Locked orders use
`POST /purchases/:id/transition` for changed fields. The server attributes approval and
accepted decisions are immutable. An accepted create immediately becomes an edit,
so a later workflow or refresh failure cannot repeat creation. Pending purchases
can record cost or PO metadata without advancing their order status.

Local robot editing keeps subsystems and mechanisms in their projects and rejects cyclic parents.
Deleting a mechanism detaches it from tasks and placements. Deleting a subsystem removes its descendants,
placed parts and linked tasks. A surviving dependency prevents deletion of its target.
Missing hard prerequisites stay blocking.
Manufacturing work must be retargeted or removed before its part definition is
deleted. Help requests are canonical Risks with category `help` and server-owned
creator attribution.

Record handoffs use the current handoff modal.
