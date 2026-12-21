# Current Web App Specification

This document captures the current web-app product and implementation shape on the `development` branch. It is intended to sit beside the older Word requirements documents and give future PRs a stable, repo-local reference for the app as it exists now.

## Alliance selection

Competition match scouting includes a role-specific pick list. Leads record reasons for the team's placement and switch the target role after a partner joins. An invitation recorded once follows the team across roles. Corrections preserve the original entry and signer in decision history.

## Match queue briefs

Competition event scouting includes alliance match briefs. A drive coach records three plans and their named partner agreements, resolves overlapping start positions and downloads the signed queue card. Changes reopen the plan and require fresh agreement. Historic cards record the original lineup and are marked when superseded.

## Season scouting forms

Leads can publish an event scouting form using previously published metrics from their team. An offline worksheet shows its issued revision, including numeric measurements or counts. Revision comparisons use matching definitions and units and display the underlying signed observations.

## Product Role

`meco-mission-control-web` is the broad-screen Mission Control client. It should prioritize high-context planning, review, configuration, and coordination workflows that are too dense for the mobile app.

The web app owns cross-project planning, coordination, resource management, evidence review and team operations. Mobile remains the quick in-shop update surface.

## Current Navigation Contract

The expanded sidebar has six primary choices. Today and Schedule open directly. Work, Robot, Shop and Team expand in place. Icon-only navigation and the guided tutorial expose individual destinations directly. The shared topbar owns the title, search, controls and plus menu.

| Area | Views |
| --- | --- |
| Today | Dashboard and action queue |
| Work | Kanban, Work logs, Risks, Results |
| Robot | Structure, Parts and Documents |
| Shop | Materials, Tools and Purchases |
| Team | People and Teams |
| Schedule | Timeline, agenda and competition events |

Keep season and project scope in the sidebar selector. Open a competition milestone in Schedule for scouting, packing and turnaround. Existing destination URLs still resolve.

### Quick entry

- Start a timer on a task and stop it from the sidebar or task details. Review the start date and minutes before saving. The timer survives reloads in this tab until a confirmed save or explicit discard.
- Open a task to record work in minutes. The default participant is the signed-in member. Work logs → plus → Draft daily recap includes board changes and recorded entries for the chosen date, even without a meeting. With filters, it summarizes matching entries across pages. Shared task time counts once and inferred hours are excluded.
- Summary is optional. Open Checklist or photo entry to paste one step per line or scan a printed list. With a blank title, choose a line or use the first line as title and review the rest as steps. With a title, import steps into an empty checklist. Steps are searchable from Kanban and Schedule. Changing projects removes attached task photos after confirmation. In Purchases, users with receiving access can choose Scan packing slip from the plus menu. The English reader runs on demand in a local browser worker. Review suggested quantities against the shipment and confirm the location. Reuse one scan for multiple lines and confirm each location. Enter unclear lines manually.
- Download a bin label from a material or tool editor using a shared workspace address. A scan identifies an item and never changes stock. Materials → plus → Reorder low stock prepares a purchase draft for review. Review remaining quantities on linked orders before requesting more.
- In Match scouting, import a single-event Blue Alliance match JSON file or paste qualification rows. Leads can share reviewed schedules across worksheets, match briefs and inspections. Redownload worksheets after changes. Use match number followed by the three red and three blue team numbers, separated by commas, tabs or spaces. Official assignments take precedence. Without assigned shifts, scouts can use the same priority list and choose different ranks. The offline worksheet offers the next uncovered match and preselects the team. Verify substitutions before saving. Export and import submissions as before.

### Local AI drafts

Linked members and mentors can request a draft from a new task's title and notes, or a shift handoff from the filtered daily recap. Only an explicit request sends the displayed text to the team server. Review a proposed title and summary before applying them to the open form. A handoff can be edited and copied. Neither action writes a record or sends a message. The controls stay hidden in local demo, tutorial and installations without a model socket.

Retrying a task save in the same open editor reuses the original creation request after a lost response. Once the task exists, its dependency list is saved in a conditional edit. If someone changes that list concurrently, refresh and reopen the task before replacing their changes.

Task details use a drawer on desktop and fill the narrow viewport. Logging work and submitting QA open from the task; milestone results open from the milestone. The originating detail returns after save or cancel, and editors protect unsaved changes. Collection filters survive destination changes within the current season/project; changing scope resets these local filters. URLs retain canonical destination, presentation and scope. Task details support Back, Forward and refresh; browser Back restores page scroll.

The former Dashboard, Readiness, Config and Reports destinations, the work-log status board, the separate part-mapping page and the standalone People workload/availability pages have been removed. Their retained behavior is owned by the views above.

Task Queue Kanban groups tasks into project swim lanes, subdivided by discipline (WorkType), with aligned status columns. A single vertical project label spans its discipline lanes on the left. Status headings use plain labels/counts; horizontal rules and alternating semantic row surfaces separate discipline lanes. Only populated lanes appear; tasks retain the active sort within each lane. Focused status views use the same grouping. Dragging between cells changes status only; it does not reassign the project or discipline. Blocked and waiting-on-dependency drops open the existing task editor.

### Home dashboard signals

Home uses the selected project (or all projects) and current bootstrap data. The active person filter also scopes tasks and task-linked risks. Each signal answers a separate project-lead decision:

This hierarchy follows dashboard evaluation research that measures whether users can complete real decisions and whether the displayed data is accurate, current, and complete, rather than rewarding chart count. PLM context also connects product structure and change workflows to manufacturing, which supports routing action rows to their owning domain. See the [dashboard evaluation framework](https://eprints.whiterose.ac.uk/id/eprint/184215/1/dashboard_evaluation.pdf), [dashboard decision study](https://osuva.uwasa.fi/items/76b8c883-a991-4901-8cac-82ac65eb3f3b), and [PTC Windchill overview](https://www.ptc.com/en/products/windchill).

| Signal | Decision question and source | Status and ordering rule | Click destination |
| --- | --- | --- | --- |
| Work and pressure | Where is unfinished work concentrated, and which tasks need attention? Uses all scoped unfinished tasks and active risks from the canonical attention queue. | One local Group by selector defaults to team and supports individual, project, subsystem, workstream and urgency. Workload stacks highlight blocked, overdue, due-soon and waiting-for-QA tasks; ordinary work retains its execution status. Unassigned alone does not imply pressure. Team attribution uses explicit responsible teams; individual attribution uses owners and assignees, excluding mentors/requesters. Risks use explicit ownership and scoped affected work, excluding mitigation-only inference. Missing targets remain visible. Multi-group attribution is deduplicated within each group and disclosed; header totals count unique tasks and risks separately. | Row labels open all tasks in the group; segments open their exact task subset. Risk counts alongside stacks open only that group's risks; the header risk count opens all scoped risks. |
| Task status | How are scoped tasks distributed across execution states? | Exact counts for not started, in progress, waiting for QA and complete; the donut reports completion by task count. | A status opens its matching tasks; the donut opens all scoped tasks. |
| Next 14 days | When are unfinished task deadlines and milestone dates clustered? | Fourteen consecutive recorded civil dates from today through day 13. Task bars stack not-started, in-progress and waiting-for-QA colors with a legend and exact status counts in their accessible labels/tooltips; milestone marker counts remain distinct; past dates appear in a separate overdue bucket. Complete records and invalid dates are excluded. This is recorded timing, not a forecast. | Day and overdue buttons open matching tasks and milestones, including empty dates. Milestones open their existing Schedule details. |
| Direct prerequisites | Which recorded prerequisite is holding up work? | Only hard, unsatisfied links from scoped unfinished dependent tasks. Shared prerequisites branch to direct waiting work. Missing references, outside-scope context, requirements and cycles remain explicit. Preview limits are disclosed and all branches remain reachable. | Prerequisites open a focused tree modal; available task/milestone nodes use existing record actions. Part prerequisites show location/readiness and waiting tasks. |

Your tasks is a compact right-hand quicklist on desktop, above the charts on narrow screens. It intersects the current dashboard project/person/search scope with the signed-in linked member's owned or assigned unfinished tasks; selecting another person never impersonates that member. Tasks are ordered by critical/high/medium/low priority, valid due date (undated/invalid last), title and identity, with every matching task reachable in a bounded scroll region. Each task opens the existing task details. Anonymous or unlinked accounts see a sign-in notice; identified members with no matching work see an empty state.

Search lives in the shared topbar. The top-left chart has one local grouping selector and combines workload with highlighted pressure; it has no measure switch or separate workload panel. Task status remains beside it, the next-14-days chart spans the following row, and direct prerequisites appear below. Search matches task/risk titles and descriptions and milestone titles/descriptions; it narrows the dashboard’s scoped record sets. Changing search or grouping closes the current drilldown. Dialogs retain selection identities and derive fresh contents from the current bootstrap; a disappearing group does not fall back to all records.

This targeted extension reuses the queue, planning predicates, shared topbar and native dialog owner. It replaces the four-milestone timeline with the 14-day date chart and separates pressure, workload, deadlines and prerequisite derivation rather than restoring synthetic health scores. No schema changes, reset or reseed are required.

A dedicated QA gate surface is deferred until that workflow is developed. Supply is reserved for a refined next-action view: prepare quote, approve, place order, await delivery or receive balance. Delivery lateness is a separate flag based on recorded expected dates; delivered status must not be equated with fully received quantity.

See [navigation-consolidation.md](navigation-consolidation.md) for the cross-client scope, validation and contract changes.

### Risks triage

Risks is a build-review surface with coordinated charts, a ranked queue and a selected-record inspector. Bottlenecks by area show unfinished work split into blocked, waiting on dependencies, QA and other work. Deadline exposure compares recorded task and mitigation deadlines. These are current-state diagnostics, not a delivery forecast or an aggregate health score. Tasks linked to multiple areas appear in each area's chart.

Selecting a chart segment filters the same deduplicated record queue; the selected context can be cleared in the shared topbar. Search, source/owner/signal filters and priority/title/due-date sorting apply to this queue. Resolved risks are excluded by default and can be included explicitly. Selecting a record reveals its context, next actions and an explicit relationship diagram. The diagram distinguishes attached work, mitigation and prerequisite links, reports missing records, and preserves cycles without inventing associations. Manufacturing attachments identify tasks with manufacturing details; purchase attachments identify purchase records and their linked tasks. A mitigation task is a response, not automatically affected work.

Ownership, severity and status changes live with the selected risk and show pending/failure feedback. Task actions use the existing task details. The full risk editor retains attachments, mitigation and audit context. Add risk remains in the shared topbar plus menu. The old severity board, repeated action-count lists, Project health dashboard and hours-based pseudo-progress are removed.

Home uses the same queue and urgency rules with all unfinished tasks included in its Work and pressure chart. Home groups never limit the Risks queue. Purchasing, manufacturing and report review records stay in their owning domain views.

## Data and API Contract Notes

The frontend normalizes bootstrap data at its boundary. Reports use the canonical `reports` and `reportFindings` collections; derived QA/test mirrors and their legacy import path are removed. Tighten the source contract and remove obsolete prototype adapters instead of expanding compatibility scaffolding.

When changing data contracts:

1. Update the platform route/schema contract first.
2. Align `src/types/**` and the relevant module under `src/lib/auth/` in this repo.
3. Validate scoped season/project behavior, including `All projects` and non-robot project cases.
4. Verify view gating for robot-only tabs and controls.

## UI and Interaction Principles

- Optimize for decision-making, not raw record display.
- Keep structure editing inside Robot → Structure, with readiness evidence linked from the relevant task or milestone.
- Do not create another standalone page when a workflow can be handled inside the responsible domain view.
- Prefer derived signals over new entities when the same meaning can be computed from tasks, work logs, QA, risks, manufacturing, purchases, and audit actions.
- Preserve keyboard and responsive behavior in topbar and timeline interactions.
- Use the shared topbar slots for functional search, filters, sort, view-specific controls, and create actions. Do not add duplicate in-view page headings or operational-summary prose; place instructions in Help/tutorial content. See [web-contributor-guide.md](web-contributor-guide.md#workspace-topbar-contract).
- Keep empty, loading, rollback, and storage-failure states explicit.

## Schedule

Schedule organizes dated work by project, then responsible team by default. The shared topbar Sort menu offers Group by Team or Subsystem. Team uses each task's explicit responsible team, retains assigned archived teams, and shows unavailable teams by identity and unassigned work in a trailing Unassigned team group. Team groups follow bootstrap team order; owners' team memberships do not assign work. Subsystem groups robot work by subsystem and non-robot work by workstream, with General for work without an available target. A shared task appears once in Team and in each linked group in Subsystem; project counts use unique task identities and explicitly describe task completion. Grouping changes presentation only, retaining filters, dates, task order and Agenda. The timeline automatically compacts when its available chart width is 720px or less, with no left column: task names, effective status icons and responsible team icons appear inside their dated bars. Compact handoff buttons sit beside the task bar or inside its trailing edge for full-range tasks. Short bars truncate content while retaining a full-description tooltip and accessible name. Project and team/subsystem headers extend across the full chart viewport and remain pinned during horizontal scrolling. Collapsed group spans occupy their own row below the heading. Wider charts show a narrow sticky Work column with the first assignee’s profile avatar and +N count, logged/allocated hours, warnings and Handoffs. Bars open the existing task editor; Handoffs opens one shared modal showing the selected task's immediate prerequisites, downstream work and recorded blockers using complete workspace context. Close, Escape and backdrop clicks dismiss it; opening a linked task dismisses it before opening the task editor. Dotted prerequisite arrows connect visible bars quietly behind tasks and above swimlane header sections; warning indicates unmet hard prerequisites, while satisfied and advisory dependencies use muted colors. Hovering or keyboard-focusing a timing bar brings all its incoming and outgoing arrows above task bars across every visible instance of that task. Pointer hover takes priority over keyboard focus; leaving the bar restores the focused task's arrows or the quiet background. Sticky task metadata and the date header remain above arrows. Hidden or collapsed tasks have no arrow endpoints.

Week and Month are the only Gantt date ranges and show calendar days. Month opens fitted to the available width. The shared topbar zoom controls adjust the timeline from 100% to 400%; changing periods, switching ranges or choosing Today resets zoom to 100%. Today returns to the current week or month while preserving the selected range. Date headers label week starts (Sunday); hovering or keyboard-focusing another date reveals its day number. Hovering the timeline highlights the day column and task row as a crosshair; scrolling or leaving clears the day highlight. Date headers focus that day's Agenda rather than creating records. All creation actions remain in the shared plus menu.

Milestones occupy a compact lane above work, opening the same milestone detail/editor as Agenda and deep links. Agenda uses compact date-grouped rows with bounded desktop scrolling and sits to the right when shown. A desktop arrow between the timeline and Agenda collapses or expands it; The topbar has no Legend or View control. Collapsing Agenda gives its width to the timeline while retaining the expand arrow. Selecting a date reopens Agenda. Phones keep the timeline visible with horizontal scrolling; selecting a date or using the floating arrow at the chart’s right edge opens Agenda in a modal drawer anchored to the right. Filtering by person or responsible team retains project/area structure. No automatic rescheduling, inferred capacity, or predictive readiness percentage is supplied.

## Implementation Guardrails

When creating a team from All seasons, choose a season if more than one is available. Projects and members follow that season. Team capacity counts students and leads on their primary team and other members on each team. The task chart counts each open task once, including undated work. Blocked tasks take precedence over overdue tasks in the chart and can appear in both detail lists.

Teams store an explicit icon and six-character hex color, editable in the existing team editor with a live preview. The Teams list and Gantt task metadata use the same stored identity, including archived teams. Names and task disciplines do not select a team's icon. Missing teams retain a neutral fallback and an unavailable-team label; unassigned work has no team icon.

Local demo snapshots use schema 4. The demo archives incompatible or incomplete snapshots under `meco.local-demo.v1.incompatible.<version>` and starts from the current examples. If quota prevents archival, it discards the incompatible snapshot. Reset demo reloads the current examples. When the browser denies access to saved data, the demo opens read-only.

Follow [CONTRIBUTING.md](../CONTRIBUTING.md) for contributor and ownership criteria.

Key implications for web-app changes:

- Give behavior one clear owner; remove redundant wiring rather than splitting files to satisfy quotas.
- Keep feature-specific CSS scoped and split by component or responsibility.
- Avoid flat directories with mixed responsibilities.
- Keep generated diagnostics under `.diagnostics/`, not in the repository root.
- Use `environment.toml` as the Codex worktree startup source of truth.

## Recent PR-Derived Product Decisions

The following recent PR themes are now part of the current spec:

- Risks connects current bottlenecks and recorded deadlines to reviewable records and explicit dependency links.
- Home prioritizes Action Required, then the next four milestones, with task status distribution as its only supporting chart. It uses current scoped data and does not imply historical trends or an aggregate readiness score.
- Attention has become Action Required and should function as cross-domain triage.
- WorkLogs Activity now shows platform audit actions, not only work-log records, and follows the
  platform retention/privacy policy for archive, delete, and admin-access behavior.
- The standalone Part Mapping page was removed from general navigation pressure.
- People includes leadership handoffs for the receiving season. Outgoing and receiving crew can keep the procedure, live or linked work evidence, independent assessment and carried exception with the signed duty transfer.
- Expand a submitted robot competition or practice result to align film with a Driver Station log. The drive team can cite paired moments, sign a change and verify it using a later measured practice run.
- Robot Configuration is map-first with draggable subsystem cards and subsystem detail editing.
- Robot Configuration follow-up work hardened rollback behavior, reset-layout scope, storage-failure handling, and robot-only topbar gating.
- Timeline subsystem rows require correct row-index propagation to keep merged-cell highlights aligned.
- Topbar portal/search behavior should avoid flicker and target churn.
- Organization audit rules are part of the expected validation and maintainability flow.

## Event retrospective actions

The Work logs plus menu starts a corrective action. Its shared topbar also opens existing event retrospectives for review. Each corrective action preserves the source event and work log, change owner, target event, and verification criterion. The crew can sign implementation, link a named packing line and record what actually happened at the next event. Rescheduling or reassigning retains the original commitment and evidence.

## Validation Expectations

Before merging web-app changes, run:

```bash
npm run verify
```

For targeted follow-ups, also run the narrow test command related to the modified view when one exists, such as:

```bash
npm run test:ci -- taskPartialSave
npm run test:ci -- PurchaseReceiving
```


## Known Documentation Drift to Avoid

- Do not describe the old primary-tab model as the current user-facing navigation.
- Do not describe Part Mapping as a normal standalone page without noting robot-only gating and Robot Configuration ownership.
- Do not describe Attention as the current label; user-facing copy is Action Required.
- Do not restore the retired Project health score or treat logged hours as completion. Risks shows recorded work states, deadlines and response links.
- Do not place Robot Configuration under generic task planning copy without noting its configuration role.

## Receiving and current evidence

Purchases show received and remaining quantities with receipt locations and history. Mentor/admin users can record partial receipts for ordered, shipped or delivered purchases. Receiving records quantity and stock destination; it does not mark work or parts ready. An acknowledged receipt stays pending reconciliation if the following refresh fails, so the same action cannot be accidentally retried.

New tasks require a title and summary of at least three characters each. They can be unassigned. Completion is available only after creation. Robot tasks use a subsystem from the selected project. Other projects allow optional workstreams. The milestone picker supports multiple links and preserves meeting and event links. Owners must be students or leads active in the project's season. Mentors active in that season may be assigned work or selected as mentors. Changing projects retains eligible assignments. Missing eligible people remain unassigned. Existing advanced and manufacturing details remain available and retain saved values when collapsed.

Part readiness uses reviewed, revision-matched evidence. Historical results remain stored; stale results do not verify a changed part revision. Required milestone criteria must exist before readiness can be established.

## Gantt status presentation

Bars use semantic status colors with task titles, status glyphs and team icons
inside each bar. Narrow charts have no left column; wider charts reveal the sticky
task-metadata column automatically, without a view toggle. Complete overrides stale blockers; otherwise open blockers precede
unmet hard prerequisites. Overdue labels count local calendar days past due
without replacing status color. Collapsed groups show a clickable summary bar aligned to their visible date
range, with task count and completion percentage over a proportional completion
fill. The tooltip and accessible description include completion, blocked and
overdue counts plus the full date range. Clicking expands the lane. Status colors pair with the task’s status glyph. Current agenda, milestone lane, team/subsystem grouping,
assignee summaries, dependency arrows and handoff modal remain authoritative.
No API/schema migration or reseed is required.

## Fitted robot hardware

The selected robot subsystem opens **Compare fitted hardware**. A season crew member captures the installed references or extends a past build with replacements, records the observed revisions and attaches scoped test results. Selecting practice and competition captures identifies differing fit, unknown revisions and evidence to review while preserving earlier builds.

## Practice configuration comparisons

A practice milestone report can compare two named robot configurations on one
repeatable drill using the same measure and unit. Each measured run contributes
to its configuration's count, median and range. A disrupted run retains its
exclusion reason. The report records the drive team's choice or decision to
retest, with its rationale. Expanding the saved report in Results shows the
comparison and the individual runs supporting it.

## Linear stock and cut lists

Open a material inventoried by length and expand **Cut lists and offcuts**. Identify each measured length with its physical mark. Marking a piece identifies existing stock on the shelf. Enter part dimensions and saw kerf in the catalog unit. The layout assigns each finished part to an individual piece. An exact whole remnant can be used intact. A completed job records measured returns under their original marks and subtracts the finished parts and waste from the stock ledger once.

## Physical stock counts

The inventory item editor contains a physical count sheet for its bin. A signed-in roster member records the quantity on the shelf. The sheet retains the unit, location, expected balance, observed quantity, variance, counter and note. A later stock movement or count requires a recount. A mentor or admin reconciles the latest valid count and the inventory history shows the resulting absolute balance, including a verified zero.

## Material build planning

Paste spreadsheet cells without headers using the exact material name, quantity per build and optional matching unit. Correct ambiguous names, duplicate lines, incompatible units and invalid quantities before including the rows. Pasting affects the scenario only. The downloaded pick list ends with reusable per-build rows for a future plan. Reconfirm dates, reserves and extra jobs each time. Historical purchases do not count as open supply.

In Materials, **Plan build** compares per-build quantities for selected materials
with shared stock and an optional reorder reserve. Countable items require whole numbers for each build and additional job. A fractional reserve rounds the shortage up to the next unit. Measured stock still permits fractions. Choosing a need-by date shows
the unreceived quantities on visible raw-material orders due by that day. A downloadable pick and buy list records inputs, stock locations, dated
orders and shortages for a second team member to act on. The planner identifies contributing orders and flags missing dates or quantities.
Unknown stock or a missing requested reserve leaves the shortfall unknown.
Review purchase opens a draft from the shortage without closing the plan. Open quantities reduce additional requests even when the delivery date is unknown or late. Low stock suggestions also deduct open requests. The exported pick list distinguishes shortages from additional requests and identifies outstanding orders to review. Only orders due by the cutoff count toward readiness. Review unknown quantities first. The draft uses the material and its active preferred vendor. Confirm the task, quantity and quote before saving. No order is placed automatically.

## Inter-team pit loans

Tools opens the pit loan desk. Issuing whole inventory units records the receiving
team and decreases shared stock. A loan stays outstanding until its full quantity
has been returned. Partial returns restore only the quantity received. Consumable
donations appear in history without a return obligation. Both issue and return
confirm a browser operation ID so retrying an interrupted request cannot move
stock twice.

## Event pit assistance

Robot competition details contain a collapsed request log. The crew records a requesting team, need, meeting point and time constraint, then compares competing offers. One offer is accepted at a time. Replacing it calls out both teams. Withdrawals reopen a request for the remaining volunteers. Confirming handoff or cancellation closes the record and retains its signed history.

## Event packing

Competition, practice and demo milestone details in Schedule offer **Packing
manifest**. Plan records items, planned counts and their physical containers.
**Copy planned quantities** starts an empty manifest from an earlier event and
resets all movement counts. **Load out** compares packed counts with the plan.
**Return** reconciles returned and consumed items with what left the shop.

Save each crew handoff. A concurrent update asks the second editor to reload
the saved manifest. Names and containers are locked for lines that have packed
items. A saved correction to zero releases that line for changes.

## Machine demonstrations and operator pairing

People records in a shared workspace retain machine-specific signed introduction, supervised use, independent use and revocation history. A signed-in, roster-linked mentor or admin records an observed demonstration for another member or records why a qualification was revoked. The machine's identity comes from the Tools catalog. Give each separately tracked machine its own tool record.

In a saved in-house manufacturing task, Machine operator pairing uses the existing owner and assignees. A supervised operator needs a distinct, independently qualified task participant on the same machine. The signing mentor or admin chooses the supervisor. An independently qualified student assigned to the task can supervise a pairing when the reviewer authorizes it. The task mentor can also supervise when independently qualified. Pairings retain their sign-offs and flag a subsequent change in qualification or task participation when reopened or refreshed.

## Manufacturing batch travelers

A new manufacturing draft uses the single active definition linked through the selected parts and its catalog stock where available. Choose unresolved fields explicitly. The traveler selects a sole waiting station. Fill remaining subtracts scrap and rework from its waiting count. Review counts and confirm the movement separately.

In a shared workspace, open an in-house manufacturing task’s advanced details to see its batch traveler. A lead, mentor or admin starts the batch with its saved piece count and ordered operations. Assigned operators and those supervisors can move part of a batch forward, hold pieces at the current station for rework, or record scrap. A reason accompanies each hold or scrap. Advancing at the last operation records finished pieces. Movement history records the time, operator, quantities and reason. A stale movement requires refreshing and selecting a source again. Task completion and QA remain separate decisions.

## Robot fault investigations

A subsystem's editor opens its fault history. Pit crew can record a symptom against a named match or bench test with a source reference and time. Interventions retain the work and changed hardware. Follow-up checks distinguish recurrence, inconclusive evidence and a symptom that could not be reproduced. A signed closure retains the reasoning and a later recurrence reopens the same history.

## Match inspections

Robot competition milestones offer **Match turnaround** in the milestone detail.
Start a match from a short list of robot-specific checks or reuse the selected
match’s check names. Every new match requires fresh signatures. A failed check
names a repair owner and records an observation. The owner signs the completed
repair, then another crew member verifies it or returns it for further work.

Open defects remain visible across matches for the whole event. The crew can
hand repairs to another active member, inspect the signature history and see
how many checks have passed for the selected match. Recording an inspection
requires a signed-in crew member linked to the season roster.

## Event spare reservations

In a saved material’s editor, open Event spare reservations to see which events hold stock, when each hold expires and who requested it. Leads, mentors and administrators can reserve, record use or release part of a reservation. Unused holds expire after the inclusive UTC date. If a shelf count falls below the reserved quantity, the sheet shows the shortage and affected events. The material build planner uses the current unreserved balance and includes event holds on its downloadable pick list.

## Battery fleet

Robot view opens the team's shared physical battery fleet from the robot toolbar. Signed-in season crew members register pack labels, record charge state, check packs out to a named robot and return them. A hold includes the crew member’s observation and remains visible after charging until a roster-linked mentor or administrator records clearance. Optional voltage observations and every rotation retain their signer and timestamp in pack history.

## Machine and mentor appointments

Under a saved in-house task’s Machine operator pairing, open Machine and mentor appointments. A current pairing with an independently qualified roster mentor enables booking. Times appear in the browser’s local time zone. Booked slots show the machine, operator, mentor and originating task, including other tasks using the same people or machine. A participant or mentor may withdraw an active slot with a reason. The original appointment remains in its task history.

## Match scouting

Competition milestone details open Match scouting. Signed-in scouts download a small self-contained worksheet prepared for the event and their roster identity. The worksheet works offline, stores saved rows in the browser and exports selected rows to a portable JSON file. A scout can correct or omit an entry before export. A signed-in event crew member may import the file on another device. Received observations retain the original scout and uploader and differentiate an observed zero from missed observation or a no-show.

## Scout coverage and breaks

The Match scouting dialog shows six driver stations by qualification match. Leads set a range for one scout, assign relief or release the remaining matches. Received station reports retain the original observer. A downloaded scouting worksheet suggests the station assigned when it was prepared and lets the scout correct a station after an offline handoff.

## Reviewing scouting observations

In Match scouting, the review queue highlights conflicting statuses or measured counts. Leads assign a question, the assigned scout records a timestamped video finding, and a lead accepts it with rationale or requests another review. Received observations retain the originals and display the accepted decision for strategy students. Later observations flag the earlier decision for review.

In competition-event scouting, Pit interviews records assigned visits, team-reported answers and unavailable contacts. A strategy lead can compare an answer against a specific match observation, assign a follow-up and close the visit with a signed outcome.

## External drawing releases

On a saved outsourced Manufacturing task, open External drawing releases to issue a drawing packet to a named supplier. Review the part, revision and quantity, record file checksums, then download the packet for the supplier. A team member records the supplier’s acknowledgement and the inspection of returned pieces. When issuing a new revision, explicitly retain any pieces the supplier should finish under the preceding revision. Downloading a superseded packet includes the replacement release ID and current outstanding balance.

## Part revision dispositions

Edit a saved Parts definition and open Revision change dispositions to review affected jobs and physical parts after changing its catalog revision. Each item retains the location, earlier evidence and decisions for that change. Leads can accept by exception, assign rework or replacement, or change an outstanding assignment. The assigned member signs completion. A different lead or mentor verifies the work or sends it back. Prior inspection evidence keeps its original revision.

## Shop planning and verification

Materials → Material build plan compares named, dated demands for each stock item. Enter additional totals in the material's unit. The temporary plan groups same-day requests, holds back current event spares and the optional reorder floor once, and counts only outstanding visible deliveries due by each date. The download includes the same daily shortages. No inventory is committed.

In the connected part editor, preview an edited revision before saving. The current impact includes affected physical parts, work in progress, outstanding released quantities and prior evidence. If the basis changes, refresh the impact and review it again. Local demo edits have no authoritative preview.

In a paired manufacturing task, enter a future window and duration including setup to find an uninterrupted opening around machine, operator and mentor bookings. Applying a suggestion fills the time fields. Booking still requires a separate confirmation and server checks. Confirm availability, stock and prerequisites separately.

A traveler reinspection identifies the original hold and records the outcome for the quantity advanced or scrapped. The web and platform changes must ship together. Compare fitted hardware identifies changed revisions, different units of the same design and missing revision information. Evidence remains attached to the original capture.

## Running a small meeting

Work logs and QA reports list assigned people first. Choose actual participants individually. A help request can reuse the latest recorded note for review before sending.

In event debriefs, logs in the event window come first. Use a short work note as a starting observation. Open pit defects link to the specific inspection. Sponsor agreements list outstanding commitments by due date and let their leads go directly to the evidence form. Grant applications show outstanding reports across awards, with the selected obligation ready for its lead to record a submission. For outreach, choose Period summary and award snapshot to copy saved figures and sources for a date range without freezing a snapshot.

If a photo upload fails, retry the same file in the open editor, choose another or discard the failed upload before saving. Discarding a failed replacement retains the earlier attachment.

Open a task to see the latest recorded note and photo independently, with assignments, open QA and test findings, and related risks. A task assigned to mitigate a risk can proceed unless separately blocked. Schedule offers one Daily recap per meeting day with logged work or dated task, risk or QA activity. The task handoff and recap identify pending QA requests and the assigned reviewer. A QA report can reuse a dated photo from the selected task’s recorded work. Changing tasks removes the attachment. Review the evidence and enter the inspection result separately. The recap lists open help requests with the reason and assigned mentor and flags attached photos without copying their URLs. Only work logs contribute time and participants. Current status may differ from the status on that date. It covers that day across the workspace scope. Applying a person, subsystem or search filter in Work logs excludes board updates from the recap. Edit the draft before copying it to Slack. Nothing posts automatically.

In Purchases, choose one stock destination for goods. A save applies edits, approval and the selected next order state together. If someone changed a pending request, reopen it to review the current terms. Approval or an order status change locks the commercial fields, including the destination. Mentors and admins can still update tracking and expected delivery. Saving sends only the shipping fields they changed. Enter whole counts for discrete units such as each, kit and box. This also applies to reserving, releasing and using event spares. Measured stock such as feet and kilograms can be fractional. After a lost response, Check again reuses the original operation even if a later delivery has reduced the balance. A confirmed quantity or location refusal releases the fields for correction. Check the refreshed stock bin before submitting again. An uncertain response keeps them locked. Slip matching considers all scoped orders even under table filters. Exact screw sizes such as 10-32 x 2 in can match a printed quantity. Ambiguous counts and pack multipliers require manual entry. Review matched slip lines and enter units or count full packs for a linked stock item. Confirm the projected balance and remaining order before submitting. Only inventory units go into the receipt, including on retry. Connected receiving retains its role checks. Demo receipts stay in the tab.

Use Team to assign an existing unowned task to a member or create work for them. In a task, request help through a linked risk. The notification menu gathers assigned help and QA requests. Start a task timer and return to it from the sidebar in the same tab. Review the duration before logging work.

For an outreach project, open Outreach evidence in Documents. Select a scheduled activity, confirm the date and source, and enter counts once. New entries suggest the duration of timed activities up to 24 hours and select the source when only one is available. Edit or clear the duration before saving. Optional activity hours, volunteer hours and estimated reach are distinct from visits and shifts. Copy the saved summary with its evidence link for Impact, grant or sponsor updates. Frozen snapshots retain the original figures. The snapshot preview, export and connected grant submission include combined hours and estimated reach only for measures recorded on every activity. Reach can include repeat visitors.

Repeat next week carries the displayed local start and end times forward seven calendar days. The daily recap lists each QA and test retest result on its own review date. It can therefore show a failed retest even when the finding is now resolved. In demo mode, QA retests update risks linked exclusively to that finding.

Attendance follows the Schedule day, including local times near UTC midnight. The first confirmation sets a missing meeting date. A reviewer seeing a different date cannot enter another batch for the same meeting.

Expand a meeting in the Schedule agenda to read or copy its local time, location and description. Repeat a meeting as an editable draft for next week. Mentors and administrators can record attendance in one pass for an eligible day. Check only people who attended and adjust the suggested duration to their total for the day across all meetings. Existing totals can be corrected. Set default hours once for new entries. Individual corrections and existing totals stay separate. A failed save refreshes totals and preserves unaffected selections. Uncheck changed entries to review their current totals and remove unavailable attendees before retrying. The demo keeps these edits in the browser.

A packing slip can suggest multiple lines. Check quantities and storage locations before receiving. Work photos and videos use configured media storage on the connected workspace. Slip and task text recognition can run without storing a photo.
