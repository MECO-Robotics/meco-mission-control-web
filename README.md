# MECO Mission Control Web

React + Vite browser frontend for MECO Mission Control.

This repository contains the broad-screen web workspace for Mission Control: planning, readiness review, robot configuration, inventory, manufacturing coordination, roster operations, reports, and help/tutorial workflows. It is designed to run against `meco-mission-control-platform` and deploy as static assets behind `nginx`. The prototype is not deployed or serving real users or operational data.

Use this README as the setup entry point. Use [`docs/web-contributor-guide.md`](docs/web-contributor-guide.md) for implementation conventions and [`docs/CURRENT_WEB_SPEC.md`](docs/CURRENT_WEB_SPEC.md) as the current product/spec reference.

Contributor setup, review expectations and validation are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Local demo and tutorials

Task logged hours are derived from work logs in both demo and tutorial workspaces, including after reload. The demo and tutorial use April 8, 2026 as today so deadlines, attendance and new reports line up with the sample season. Elapsed timers still use real time. On first load, older demo snapshots reset automatically along with pending demo stock retries and the demo timer. Signed-in data is unaffected.

Unsigned demo users edit an isolated workspace in browser `sessionStorage`. The initial anonymized examples are downloaded with a read-only bootstrap request; subsequent workspace reads, edits, photos, and refreshes stay in that tab. Nothing is queued or uploaded when signing in. Reload keeps demo changes; **Reset demo** downloads the current anonymized examples with a read-only request, and closing the tab ends its storage lifetime.

Interactive tutorials use a separate in-memory copy of the examples, even for signed-in users. Starting a chapter restores that tutorial baseline. Ending the tutorial restores the previous workspace; tutorial changes are discarded on exit or reload. The header identifies both modes as **no sync**. Real signed-in workspaces continue using the authenticated API.

CAD and Structure share the example robot preview when that robot is selected or is the only robot in scope. Selecting a component opens links to its placement and related work, and preselects its current part revision for the image. Repeated names are matched by assembly occurrence. In Parts, open a definition and choose **Show in CAD** beside an instance to isolate it. **Download STEP** saves the original model. **Import STEP file** previews a separate file locally without inheriting the example links. **Return to robot assembly** restores the example model. The version 6 demo snapshot refreshes older examples automatically.

Server-side STEP imports and Onshape connections are unavailable in local modes; robot maps, parts, materials, planning, roster, and reports can be edited locally. Roster assignments, report participants, work logs, and subsystem ownership use the same local member IDs. Deleting a member removes their references throughout that workspace; stale selections are rejected. Roster metrics respect season membership. Browser storage errors are surfaced without publishing failed writes. Demo snapshots carry a schema version; incompatible or malformed snapshots are archived when browser storage permits, otherwise they may be removed, then reset to current examples on startup. For manual demo recovery, run `sessionStorage.removeItem("meco.local-demo.v1")` in the browser console, then reload.

## Table of Contents

- [What This Repo Owns](#what-this-repo-owns)
- [System Overview](#system-overview)
- [Quick Start](#quick-start)
- [Common Development Tasks](#common-development-tasks)
- [Current Navigation Model](#current-navigation-model)
- [View-to-File Map](#view-to-file-map)
- [Application Architecture](#application-architecture)
- [Repository Layout](#repository-layout)
- [Data Flow and API Boundary](#data-flow-and-api-boundary)
- [Authentication Behavior](#authentication-behavior)
- [Environment Variables](#environment-variables)
- [Validation and Testing](#validation-and-testing)
- [Development Workflow](#development-workflow)
- [Contributor Guide](docs/web-contributor-guide.md)
- [Issue Labels](#issue-labels)
- [Deployment and Operations](#deployment-and-operations)
- [Release Readiness Checklist](docs/release-readiness-checklist.md)
- [Troubleshooting](#troubleshooting)
- [Cross-Repo Responsibilities](#cross-repo-responsibilities)
- [Requirements and Specs](#requirements-and-specs)

## What This Repo Owns

`meco-mission-control-web` owns the dense desktop/tablet experience for Mission Control.

It should be the first place to implement workflows that need:

- large planning surfaces
- cross-domain review
- configuration editing
- timeline/board comparison
- evidence review
- audit activity review with retention-aware visibility
- mentor/admin context
- richer filtering and diagnostics

The mobile app (`meco-mission-control-mobile`) remains the faster in-shop update surface. Shared behavior should stay contract-compatible, but this repo is the primary home for higher-context workflows.

Current web responsibilities are organized into Home, Work, Resources and Team, with contextual record editing and evidence submission. See the navigation model below.

## System Overview

Intended deployment topology:

```text
Browser
  |
  | static assets, /api/*, /health
  v
nginx on VPS
  |-- serves web build from /opt/pm-web/site
  |-- proxies /api/* and /health
  v
meco-mission-control-platform on 127.0.0.1:8080
  |
  v
Postgres
```

Repos involved:

- `meco-mission-control-web`: this React/Vite frontend
- `meco-mission-control-platform`: Fastify + Prisma API and persistence
- `meco-mission-control-mobile`: mobile client for fast in-shop updates

`deploy/pm-web.nginx.conf` describes the target nginx setup: redirect HTTP to HTTPS on `meco-pm.duckdns.org`, serve static web files from `/opt/pm-web/site`, and proxy API/health routes to `127.0.0.1:8080`.

## Quick Start

### Prerequisites

- Node.js `22+` recommended; CI uses Node `22`
- `npm`
- A running local `meco-mission-control-platform` backend, usually on `http://localhost:8080`

### Install

```bash
npm install
```

### Configure env

```bash
cp .env.example .env
```

On Windows PowerShell, create `.env` manually if needed.

Default local frontend API behavior expects:

```env
VITE_API_BASE_URL=/api
VITE_DEV_PROXY_TARGET=http://localhost:8080
VITE_DEV_SERVER_HOST=127.0.0.1
VITE_DEV_SERVER_PORT=5173
```

### Run locally

```bash
npm run dev
```

Default Vite URL without an explicit port is:

```text
http://127.0.0.1:5173
```

With the committed `.env.example` values, use:

```text
http://127.0.0.1:5173
```

Hot-module replacement is intentionally disabled because React Fast Refresh injects
an inline bootstrap script that violates the app's script CSP. Refresh the browser
after local source changes.

### Validate before pushing

```bash
npm run verify
```

`verify` runs bootstrap contract verification, workflow security checks, typecheck, lint, Jest CI tests, and the production bundle build.

## Common Development Tasks

### Add or change a workspace view

1. Find the user-facing navigation key in `src/lib/workspaceNavigation/*`.
2. Find the section renderer in `src/features/workspace/components/sections/*`.
3. Implement the view under `src/features/workspace/views/*`.
4. Add helper/model code near the view if it is view-specific.
5. Add or update tests near existing tests for that view.
6. Run a targeted test, then `npm run verify`.

### Add a sidebar or topbar destination

1. Update navigation types in `src/lib/workspaceNavigation/types.ts`.
2. Update labels/order/targets in `src/lib/workspaceNavigation/constants.ts`.
3. Update helper logic in `src/lib/workspaceNavigation/helpers.ts` if route matching changes.
4. Wire the target into the relevant workspace section component.
5. Check all-project, robot-project, and non-robot-project gating.

### Add a backend-backed record mutation

1. Confirm or implement the backend endpoint in `meco-mission-control-platform`.
2. Add or update frontend request code under `src/lib/auth/*`.
3. Update shared frontend types under `src/types/*`.
4. Wire the action through the relevant app hook:
   - `useAppWorkspaceTaskActions`
   - the relevant hook in `src/app/workspaceCatalog` (material editing owns its draft and commands)
   - `useAppWorkspaceReportActions`
   - `useAppWorkspaceRosterActions`
5. Compose the actual component props once in `AppWorkspaceShellView`; do not add key catalogs or controller projections.
6. Add optimistic UI, rollback, unauthorized handling, and data refresh behavior where appropriate.

### Add or change bootstrap data fields

1. Update backend bootstrap shape first.
2. Update frontend types in `src/types/*`.
3. Update canonical boundary defaults in `src/lib/auth/bootstrap` when payload fields change.
4. Update derived selectors/hooks under `src/app/hooks` or view-local model helpers.
5. Check empty and canonical data, selected season/project, and `All projects` behavior.

### Change robot configuration behavior

Start with:

- `src/features/workspace/views/taskQueue/TaskRobotMapPlaceholderView.tsx`
- robot-map helper/model files in that view folder
- subsystem layout utilities under `src/lib/appUtils/subsystemLayout`
- subsystem/mechanism/part actions under app workspace catalog/task hooks

Required checks:

- dragging and persisted layout
- reset/auto-arrange behavior
- selected subsystem detail panel
- mechanism and part-instance edit flows
- robot-only gating
- storage/API failure rollback behavior

### Change top-level app shell behavior

Start with:

- `src/app/AppWorkspaceCoreImpl.tsx`
- `src/app/hooks/useAppWorkspaceController.ts`
- `src/app/hooks/useAppWorkspaceState.ts`
- `src/app/hooks/useAppWorkspaceModel.ts`
- `src/app/shell/*`
- `src/components/layout/*`

Avoid pushing view-specific business logic into the shell. The shell should compose state, routing, layout, auth gates, modals, and cross-view controls.

## Current Navigation Model

The app uses the original sidebar implementation: Home shortcut, expandable Work/Resources/Team sections, icon subitems, compact flyouts, and its existing responsive overlay. The topbar displays the current page title. The native mobile app retains labeled bottom navigation.

| Area | Views | Consolidation |
| --- | --- | --- |
| Home | Priority work, upcoming milestones, Needs attention | One attention row per source record; Project health expands on demand |
| Work | Tasks, Schedule, Risks, Activity | Schedule offers Calendar, Timeline and Agenda; Activity filters work logs, changes, QA and milestone results |
| Resources | Materials/Documents, Parts, Purchases, Manufacturing, Structure | Manufacturing uses a process filter; installed parts live under their definition; CAD import opens from Structure |
| Team | People, Attendance | People combines directory, presence, availability and workload |

Tasks opens first in Work. Robot-only Parts and Manufacturing require a robot project. Structure requires a selected project and uses the robot map or the non-robot workflow view. All-project Resources exposes Materials and Purchases. Non-robot projects use Documents and Purchases. Home remains available without a season; other collections require season data. Help and account controls remain utilities.

Task details use a drawer on desktop and fill the narrow viewport. Logging work and submitting QA open from the task; milestone results open from the milestone. The originating detail returns after save or cancel, and editors protect unsaved changes. Collection filters survive destination changes within the current season/project; changing scope resets these local filters. URLs retain canonical destination, presentation and scope. Task details support Back, Forward and refresh; browser Back restores page scroll.

The former Dashboard, Readiness, Config and Reports destinations, the work-log status board, the separate part-mapping page and the standalone People workload/availability pages have been removed. Their retained behavior is owned by the views above.

See [navigation-consolidation.md](docs/navigation-consolidation.md) for the cross-client scope, validation and contract changes.

## View-to-File Map

Use this table to find the right implementation area before changing UI behavior.

| User-facing area | Primary files |
| --- | --- |
| App/auth gate | `src/app/AppWorkspaceCoreImpl.tsx`, `src/app/hooks/useAppAuth.ts` |
| Shell/controller composition | `src/app/hooks/useAppWorkspaceController.ts`, `src/app/shell/*` |
| Workspace panel routing | `src/features/workspace/WorkspaceContent.tsx`, `src/features/workspace/components/WorkspaceContentPanelsView.tsx` |
| Navigation constants | `src/lib/workspaceNavigation/types.ts`, `src/lib/workspaceNavigation/constants.ts`, `src/lib/workspaceNavigation/helpers.ts` |
| Calendar | `src/features/workspace/views/taskCalendar/TaskCalendarView.tsx` |
| Timeline | `src/features/workspace/views/timeline/*` |
| Robot Configuration | `src/features/workspace/views/taskQueue/TaskRobotMapPlaceholderView.tsx` and related robot-map helpers |
| Tasks board | `src/features/workspace/views/taskQueue/TaskQueueView.tsx` |
| Milestones | `src/features/workspace/views/milestones/*` |
| Action Required / Risks / Metrics | `src/features/workspace/views/RisksView.tsx` and related risk/metrics helpers |
| Work logs / Activity | `src/features/workspace/views/workLogs/*` |
| Activity / QA / Milestone results | `src/features/workspace/views/WorkLogsView.tsx`, `src/features/workspace/views/workLogs/*`, `src/features/workspace/modals/workReports/*` |
| Manufacturing | `src/features/workspace/views/manufacturing/*` |
| Inventory | `src/features/workspace/views/inventory/*` |
| Subsystems | `src/features/workspace/views/subsystems/*` |
| Roster | `src/features/workspace/views/roster/*` |
| Help/tutorial | `src/features/workspace/views/help/*`, `src/app/interactiveTutorial/*` |
| Shared workspace shells | `src/features/workspace/components/*` |
| API and auth helpers | `src/lib/auth/*` |
| Payload builders/utilities | `src/lib/appUtils/*` |
| Shared frontend types | `src/types/*` |

## Application Architecture

The app follows a composition pattern:

```text
App.tsx
  -> AppWorkspaceCoreImpl
      -> auth/config gate
      -> SignInScreen or AppWorkspaceShellView
          -> useAppWorkspaceController
              -> useAppWorkspaceState
              -> useAppWorkspaceDerived
              -> useAppWorkspaceLoader
              -> domain action hooks
          -> WorkspaceContent
              -> section renderers
              -> concrete views
```

### Main layers

| Layer | Responsibility | Avoid putting here |
| --- | --- | --- |
| `src/app` | auth gate, shell state, workspace controller, app-level effects | view-specific UI details |
| `src/components` | shared layout and reusable primitives | domain-specific business rules |
| `src/features/workspace/components` | workspace panel composition and section routing | individual view model complexity |
| `src/features/workspace/views` | concrete user workflows | global app/session concerns |
| `src/lib/auth` | API requests, auth/session helpers, bootstrap normalization | visual/UI logic |
| `src/lib/appUtils` | payload builders and reusable domain utilities | React component state |
| `src/types` | shared frontend contract types | implementation functions |

### Controller/action flow

The workspace controller is intentionally split:

- `useAppWorkspaceState`: local UI state, selected tab/view, selected season/project/member, report modal state, toast state
- `useAppWorkspaceDerived`: derived selections, filtered records, scope helpers
- `useAppWorkspaceLoader`: workspace bootstrap loading, unauthorized handling, uploads, refresh helpers
- `useTaskEditor`: task draft/details state, create/edit/report handoff, guarded multi-stage saves with acknowledged relation IDs for retry. Refresh preserves unsaved drafts; scope changes stop subsequent writes.
- `useWorkspaceEventActions`: meeting and milestone commands with explicit workspace dependencies.
- `src/app/workspaceCatalog`: material, purchase, manufacturing, and six structure editors own their drafts, open/close state, and commands; `useAppWorkspaceModel` composes them with explicit dependencies. Refresh preserves unsaved drafts; missing records or a season/project change close affected catalog editors. Their pending writes cannot close a newer editor or replace its error/busy state.
- `useAppWorkspaceReportActions`: QA/report mutations
- `useAppWorkspaceRosterActions`: member/roster mutations
- `AppWorkspaceShellView`: derives navigation and composes actual shell/content/modal props once, without intermediate key catalogs

Do not pass the full app model into new components by default. Prefer the concrete inputs the component uses.

## Repository Layout

```text
.github/
  workflows/              # CI/deploy workflows

deploy/
  pm-web.nginx.conf       # Production nginx site config

docs/
  CURRENT_WEB_SPEC.md     # Living current web-app spec
  *.docx                  # Historical requirements/spec baselines

scripts/
  codex-worktree-bootstrap.mjs

src/
  app/
    hooks/                # App/workspace state, derived data, loader, actions, controller builders
    interactiveTutorial/  # Guided tutorial state and definitions
    shell/                # App shell view composition
    AppWorkspaceCoreImpl.tsx

  components/
    layout/               # Sidebar, topbar, icons, portal slots
    ui/                   # Shared low-level UI components

  features/
    auth/                 # Auth/sign-in screens
    workspace/
      components/         # Workspace panel composition and section renderers
      shared/             # Workspace shared defaults, filters, model helpers
      views/              # Concrete workspace views by domain
      Workspace*.tsx      # Workspace entrypoints and modal hosts

  lib/
    auth/                 # Auth, session, bootstrap, record API, and preference helpers
    appUtils/             # Payload builders and domain utility helpers
    workspaceNavigation/  # Navigation types, constants, helpers

  types/                  # Frontend contract and record types
```

Operational files:

- `CONTRIBUTING.md`: contributor setup, ownership criteria, validation and reviewable PR workflow
- `environment.toml`: Codex worktree startup source of truth. The Node bootstrap works on Linux, macOS and Windows; `WEB_HOST`/`WEB_PORT` override its address, `npm_config_cache` selects the dependency cache, and `codex-web.log` records Vite output. It uses `npm ci` and strict port selection.
- `.env.example`: local env template
- `.env.production.example`: production env template
- `package.json`: scripts and dependencies

## Data Flow and API Boundary

The frontend API and auth helpers live in focused modules under `src/lib/auth/`.

High-use endpoint groups:

- Bootstrap and auth:
  - `GET /api/bootstrap`
  - `GET /api/auth/config`
  - `GET /api/auth/web/session`
  - `POST /api/auth/web/google`
  - `POST /api/auth/email/start`
  - `POST /api/auth/web/email/verify`
  - `POST /api/auth/web/dev-bypass` in non-production only
  - `POST /api/auth/web/logout`
- Planning/workflow:
  - `POST/PATCH /api/tasks`
  - `POST/PATCH/DELETE /api/events`
  - `POST /api/seasons`
  - `POST/PATCH /api/subsystems`
  - `POST/PATCH/DELETE /api/mechanisms`
- Inventory/manufacturing/artifacts:
  - `POST/PATCH/DELETE /api/materials`
  - `POST/PATCH/DELETE /api/part-definitions`
  - `POST/PATCH/DELETE /api/part-instances`
  - `POST/PATCH /api/purchases`
  - `POST/PATCH /api/manufacturing`
  - `GET/POST/PATCH/DELETE /api/artifacts`
- People/work logs:
  - `POST/PATCH/DELETE /api/members`
  - `POST /api/work-logs`
- Team groups:
  - `GET/POST /api/responsible-groups`
  - `PATCH /api/responsible-groups/:groupId` (including archive/restore with `isArchived`)

ResponsibleGroup remains the Task assignment dimension; group workload and capacity are derived from Members, Tasks, and WorkLogs and are never persisted as totals.
- User preferences:
  - `GET/PATCH /api/users/me/preferences`

### Bootstrap normalization

Bootstrap normalization fills empty defaults for artifact URIs and schedule times. The platform supplies canonical collections and records; normalization does not synthesize missing records, scopes, project buckets, or legacy payload fields.

When changing backend contracts:

1. Update `meco-mission-control-platform` route validation/schema first.
2. Update frontend types in `src/types/*`.
3. Update request/normalization code in `src/lib/auth/*`.
4. Update view models/selectors that derive from the changed fields.
5. Test with scoped season/project selection, `All projects`, robot project, and non-robot project states.

## Authentication Behavior

Authentication state is backend-driven.

Startup flow:

1. Frontend calls `GET /api/auth/config`.
2. If auth is enabled, sign-in is required.
3. If auth is not enabled, workspace remains accessible with auth config messaging.

Supported sign-in paths:

- Google Identity Services token exchange via `POST /api/auth/web/google`
- Email code flow via:
  - `POST /api/auth/email/start`
  - `POST /api/auth/web/email/verify`
- Dev-only bypass via `POST /api/auth/web/dev-bypass` when backend exposes it outside production

Important behavior details:

- The reusable session identifier is held only in a 12-hour, revocable,
  `HttpOnly`, `SameSite=Lax` cookie. Frontend JavaScript cannot read it.
- A session-bound CSRF token is held only in memory and sent as
  `X-CSRF-Token` on unsafe authenticated requests.
- Legacy `meco.session.token` values are removed from both `localStorage` and
  `sessionStorage`; they are never migrated or replayed.
- On `401` responses, in-memory session state is cleared and the user is forced
  to re-authenticate. Logout revokes the server record before clearing the UI.
- Session validity is rechecked periodically.
- Google sign-in only renders on secure hosts:
  - localhost (`localhost`, `127.0.0.1`, `::1`)
  - HTTPS origins

### Local Google SSO testing

Use the Vite proxy so browser origin remains `http://127.0.0.1:5173` while API traffic stays under `/api`.

If Google sign-in fails locally because the backend-provided client is not authorized for localhost:

- Add `http://127.0.0.1:5173` to authorized JavaScript origins for that OAuth web client, or
- Set `VITE_LOCAL_GOOGLE_CLIENT_ID` to a localhost-authorized client ID.

The frontend never needs a Google client secret.

For production, Google web sign-in requires HTTPS for non-localhost origins.

## Environment Variables

Frontend env vars are read by Vite through `import.meta.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | Base path for API requests from the browser client. Keep as `/api` for same-origin proxying in dev/prod. |
| `VITE_DEV_PROXY_TARGET` | `http://localhost:8080` | Dev-server proxy target for `/api`. Only used by Vite dev server. |
| `VITE_LOCAL_GOOGLE_CLIENT_ID` | unset | Optional localhost-only override for Google web client ID during local development. |
| `VITE_DEV_SERVER_HOST` | `127.0.0.1` | Optional local Vite dev-server host override. |
| `VITE_DEV_SERVER_PORT` | unset | Optional local Vite dev-server port override. `.env.example` uses `5173`. |

Production example:

```env
VITE_API_BASE_URL=/api
```

## Validation and Testing

### Main quality gate

Run before merge/deploy:

```bash
npm run verify
```

`verify` runs:

1. `npm run verify-contracts`
2. `npm run test:security-workflows`
3. `npm run typecheck`
4. `npm run lint`
5. `npm run test:ci`
6. `npm run build:bundle`


### Targeted commands

| Command | Use when |
| --- | --- |
| `npm run typecheck` | changing types, API payloads, component props, navigation keys |
| `npm run lint` | changing React hooks, imports, or general TS/TSX code |
| `npm run test:ci` | validating the full Jest suite in CI mode |
| `npm run test:watch` | iterating locally on a specific unit/view test |
| `npm run build:bundle` | checking Vite production bundle correctness |
| `npm run verify-contracts` | validating canonical JSON Schema and matching it to the platform contract (`development` by default, `main` for main-targeting CI) |
| `npm run test:security-workflows` | testing the trusted merge-gate validation helpers |

### Useful targeted test patterns

```bash
npm run test:ci -- taskPartialSave
npm run test:ci -- PurchaseReceiving
npm run test:ci -- AppSidebar
```

Use targeted tests first when narrowing behavior, then run `npm run verify` before marking the PR ready.

## Development Workflow

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, ownership criteria, validation and reviewable PR flow. Branch protection and merge approval gates are disabled during prototype development; CI validation remains enabled. Keep diagnostics outside tracked source. Shared skills are optional ignored local imports; synchronize explicitly rather than treating them as application dependencies.

The snapshot job packages the verified bundle from the same CI run; it does not reinstall dependencies or rebuild.

## Issue Labels

Use Mission Control labels so web issues sort consistently with the rest of the project.

Every implementation issue should carry one label from each core group:

| Group | Labels | Use |
| --- | --- | --- |
| Area | `area:web`, `area:docs`, `area:cad`, `area:qa`, `area:auth` | Primary product or technical surface affected by the issue. Add a second area only when the acceptance criteria genuinely cross surfaces. |
| Type | `type:bug`, `type:feature`, `type:tech-debt`, `type:ux-review` | Kind of work expected from the issue. Use `type:ux-review` for assessment/refinement tickets, not for every UI change. |
| Priority | `priority:p0`, `priority:p1`, `priority:p2`, `priority:p3` | Delivery urgency. `p0` is production-stopping, `p1` blocks important user workflows, `p2` is planned backlog work, and `p3` is polish or opportunistic cleanup. |

Supporting labels:

- `blocked`: work cannot proceed until the issue names a concrete dependency or missing decision.
- `needs-design`: UX, copy, or workflow direction is needed before implementation should start.

Issue templates default to web area labels and conservative priorities. Adjust labels during triage when an issue belongs to docs, CAD, QA, auth, or a different priority.

## Deployment and Operations

Use [`docs/release-readiness-checklist.md`](docs/release-readiness-checklist.md) before merging/deploying to production.

### CI/CD workflow

GitHub Actions file:

```text
.github/workflows/deploy-vps.yml
```

Trigger conditions:

- Pushes to `main` affecting application sources, production build inputs, the deployment workflow, or deployment scripts. Jest-only changes and lint configuration changes skip automatic deployment.
- Manual `workflow_dispatch`

Pipeline summary:

1. Deploy source gate:
   - allow only `main`, optionally with a matching release manifest
2. Validate job:
   - install deps with `npm ci`
   - typecheck
   - build production bundle
3. Deploy job:
   - verify the VPS against the pre-provisioned SSH host key
   - create a timestamped backup under `/opt/pm-backups/web`
   - download the validated `dist` artifact
   - rsync `dist/` to `/opt/pm-web/site`
   - upload `deploy/pm-web.nginx.conf` to `/opt/pm-web/deploy/`
   - ensure `nginx` installed/configured
   - reload/restart `nginx`
   - verify `/` and `/health`

### Required GitHub secrets

Set in `MECO-Robotics/meco-mission-control-web`:

- `VPS_HOST`
- `VPS_USER`
- `VPS_SSH_KEY`
- `VPS_SSH_KNOWN_HOSTS` (the exact trusted `known_hosts` entry obtained out-of-band)

Do not generate `VPS_SSH_KNOWN_HOSTS` during deployment. When the VPS host key is
intentionally rotated, confirm the new fingerprint through the VPS provider console,
replace the production-environment secret, and run a manual deployment. A mismatch
fails before the backup or file transfer starts.

### Runtime paths on server

- Static site root: `/opt/pm-web/site`
- Uploaded nginx config: `/opt/pm-web/deploy/pm-web.nginx.conf`
- Active nginx site file: `/etc/nginx/sites-available/pm-web`
- Enabled nginx symlink: `/etc/nginx/sites-enabled/pm-web`

## Troubleshooting

### Could not load authentication configuration

Check:

- backend is running
- Vite proxy target is correct
- `/api/auth/config` returns valid JSON
- `VITE_API_BASE_URL` is `/api` for local proxy behavior

### API calls fail in local dev

Check:

- `VITE_API_BASE_URL=/api`
- backend is reachable at `VITE_DEV_PROXY_TARGET`
- backend is running on the expected port
- backend CORS/origin settings match local frontend when needed

### Google sign-in origin mismatch

Check:

- current frontend origin is in OAuth client authorized JavaScript origins
- localhost testing uses either the backend-provided localhost-authorized client or `VITE_LOCAL_GOOGLE_CLIENT_ID`
- production host uses HTTPS

### Repeated session expiry or forced sign-out

Check:

- whether the platform's `WebSession` schema has been deployed
- local/server clock skew
- whether `/api/auth/web/session` returns `401`
- whether the browser accepts the first-party `meco_web_session` cookie
- whether `CORS_ORIGIN` contains the exact web origin for direct API calls

### Missing data after switching season/project

Remember:

- workspace data is scoped by selected season/project
- `All projects` can hide project-specific tabs
- manufacturing appears only for robot project scope
- Robot Configuration and part-mapping support are robot-project specific
- bootstrap normalization fills empty defaults for artifact URIs and schedule times; it does not create missing backend records

### View appears blank after navigation changes

Check:

- `src/lib/workspaceNavigation/types.ts` includes the new tab/subview key
- `constants.ts` includes the subitem and target
- section renderer activates the correct `WorkspaceSubPanel`
- active tab and subview state are initialized in `useAppWorkspaceState`
- all-project/non-robot gating is not redirecting the view

### Layout or CSS regression after refactor

Check:

- component still imports the correct scoped CSS entrypoint
- global CSS was not expanded for component-specific behavior
- affected interaction tests still cover keyboard/responsive behavior where relevant

## Cross-Repo Responsibilities

Use [`public/docs/cross-repo-architecture.md`](public/docs/cross-repo-architecture.md) for the target web, mobile, platform, Postgres, storage, Slack, Onshape, and deployment relationship diagram.

Related repos:

- `meco-mission-control-platform`: API routes, validation, persistence, auth config truth
- `meco-mission-control-mobile`: mobile-focused client workflows

For auth, payload, schema, or API behavior changes:

1. Update backend contract and validation first.
2. Align frontend types and API client.
3. Re-test full flow end-to-end from web UI.
4. Confirm mobile behavior if the changed contract is shared.

For deployment changes:

1. Update this repo's workflow/nginx/static asset behavior.
2. Confirm platform deploy/runtime assumptions still match.
3. Confirm `/health` and `/api/*` proxy behavior.

## Requirements and Specs

Current living specs and requirements references in `docs/`:

- `docs/CURRENT_WEB_SPEC.md` — current repo-local web app spec aligned to recent PRs and current navigation.
- `docs/MECO_MVP_Spec_v11.docx`
- `docs/MECO_MVP_Spec_v10.docx`
- `docs/MECO_Requirements_v11.docx`
- `docs/MECO_Requirements_v10_clean.docx`
- `docs/MECO_Requirements.docx`

Use `docs/CURRENT_WEB_SPEC.md` as the first reference for current web-app behavior. Treat the Word documents as historical baseline/spec sources unless they are explicitly refreshed in a future docs PR.
