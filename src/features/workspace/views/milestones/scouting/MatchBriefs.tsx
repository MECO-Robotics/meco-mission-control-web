import { scheduledAlliances, type Schedule } from "./qualifications";
import { useState, type FormEvent } from "react";
import { useMachineRecord } from "@/features/workspace/shared/machineTraining/useMachineRecord";

type Action = "start" | "propose" | "confirm" | "issue" | "replace" | "reopen";
type Plan = {
  team: number;
  start: number;
  opening: string;
  role: string;
  contingency: string;
};
type Agreement = {
  team: number;
  contact: string;
  method: string;
  actorName: string;
  at: string;
};
type Card = {
  teams: number[];
  positions: string[];
  plans: Plan[];
  confirmations: Agreement[];
  queueNote: string;
};
type Issued = Card & { id: string; actorName: string; at: string };
type Brief = Card & {
  id: string;
  match: string;
  alliance: string;
  conflicts: number[][];
  issuedId: string | null;
  issued: Issued[];
  history: {
    command: {
      kind: Action;
      operationId: string;
      team?: number;
      replacement?: number;
      reason?: string;
    };
    actorName: string;
    at: string;
  }[];
};
type Register = { actor?: { id: string }; canManage: boolean; briefs: Brief[] };
const labels: Record<Action, string> = {
  start: "Start match brief",
  propose: "Record team plan",
  confirm: "Record partner agreement",
  issue: "Issue queue brief",
  replace: "Replace a team",
  reopen: "Reopen issued brief",
};

function download(brief: Brief, version: Issued) {
  const lines = [
    brief.match + " · " + brief.alliance + " alliance",
    "Brief " + version.id,
    "Issued " + version.at + " by " + version.actorName,
  ];
  if (brief.issuedId !== version.id)
    lines.push(
      "Historical brief. This version has been reopened or superseded.",
    );
  lines.push("Queue note: " + version.queueNote);
  for (const team of version.teams) {
    const plan = version.plans.find((p) => p.team === team)!,
      agreement = version.confirmations.find((c) => c.team === team)!;
    lines.push(
      "",
      "Team " + team,
      "Start: " + version.positions[plan.start],
      "Opening: " + plan.opening,
      "Role: " + plan.role,
      "Contingency: " + plan.contingency,
      "Confirmed with " +
        agreement.contact +
        " via " +
        agreement.method +
        "; recorded by " +
        agreement.actorName +
        " at " +
        agreement.at,
    );
  }
  const url = URL.createObjectURL(
    new Blob([lines.join("\r\n")], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download =
    "match-brief-" +
    brief.match.replace(/[^\w-]/g, "_") +
    "-" +
    version.id +
    ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MatchBriefs({ path, schedule }: { path: string; schedule?: Schedule | null }) {
  const alliances = scheduledAlliances(schedule);
  const { data, load, busy, message } = useMachineRecord<Register>(
    path + "/match-briefs",
  );
  const [selected, select] = useState(""),
    [edit, setEdit] = useState<Action>(),
    [team, setTeam] = useState("");
  const [basis, setBasis] = useState<string>();
  const brief = data?.briefs.find((b) => b.id === selected);
  function begin(kind?: Action) {
    setEdit(kind);
    setTeam("");
    setBasis(
      kind && kind !== "start"
        ? brief?.history.at(-1)?.command.operationId
        : undefined,
    );
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!edit) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    let command: object;
    if (edit === "start") {
      command = {
        kind: edit,
        match: fields.match,
        alliance: fields.alliance,
        teams: [1, 2, 3].map((i) => Number(fields["team" + i])),
        positions: [1, 2, 3].map((i) => fields["position" + i]),
      };
    } else if (brief)
      command = {
        ...fields,
        kind: edit,
        briefId: brief.id,
        previousId: basis,
        ...(fields.team ? { team: Number(fields.team) } : {}),
        ...(edit === "propose" ? { start: Number(fields.start) } : {}),
        ...(fields.replacement
          ? { replacement: Number(fields.replacement) }
          : {}),
      };
    else return;
    if (await load(command)) {
      begin();
      if (edit === "start") select("");
    }
  }
  function button(kind: Action) {
    return (
      <button
        type="button"
        className="ghost-button"
        onClick={() => begin(kind)}
      >
        {labels[kind]}
      </button>
    );
  }
  const complete = brief && brief.plans.length === 3 && !brief.conflicts.length;
  return (
    <details
      onToggle={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.open && !edit) {
          void load();
        }
      }}
    >
      <summary>Alliance match briefs</summary>
      {busy && <p role="status">Updating brief…</p>}
      {message && <p role="alert">{message}</p>}
      <fieldset disabled={busy}>
        <legend>Drive team queue card</legend>
        {data && (
          <>
            <label className="field">
              Match and alliance
              <select
                disabled={Boolean(edit)}
                value={selected}
                aria-label="Match and alliance"
                onChange={(e) => {
                  select(e.target.value);
                  begin();
                }}
              >
                <option value="">Choose a brief</option>
                {data.briefs.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.match} · {b.alliance} ·{" "}
                    {b.issuedId ? "Issued" : "In preparation"}
                  </option>
                ))}
              </select>
            </label>
            {data.canManage && !edit && button("start")}
            {brief && edit !== "start" && (
              <>
                <ul>
                  {brief.teams.map((n) => {
                    const plan = brief.plans.find((p) => p.team === n),
                      agreed = brief.confirmations.find((a) => a.team === n);
                    return (
                      <li key={n}>
                        <strong>Team {n}</strong>
                        {plan ? (
                          <p>
                            Start · {brief.positions[plan.start]}
                            <br />
                            Opening · {plan.opening}
                            <br />
                            Role · {plan.role}
                            <br />
                            Contingency · {plan.contingency}
                          </p>
                        ) : (
                          <p>Team plan needed</p>
                        )}
                        {agreed ? (
                          <p>
                            Agreed with {agreed.contact} via {agreed.method} ·
                            Recorded by {agreed.actorName}
                          </p>
                        ) : (
                          <p>Agreement pending</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {brief.conflicts.map((teams) => (
                  <p role="alert" key={teams.join("-")}>
                    Starting position shared by teams {teams.join(" and ")}.
                    Record the agreed change before confirmation.
                  </p>
                ))}
                {!edit && (
                  <>
                    {data.actor && !brief.issuedId && button("propose")}
                    {data.actor &&
                      complete &&
                      brief.confirmations.length < 3 &&
                      button("confirm")}
                    {data.canManage &&
                      !brief.issuedId &&
                      brief.confirmations.length === 3 &&
                      button("issue")}
                    {data.canManage && brief.issuedId && button("reopen")}
                    {data.canManage && button("replace")}
                  </>
                )}
                {brief.issued.map((v) => (
                  <p key={v.id}>
                    {brief.issuedId === v.id ? "Current" : "Historical"} brief ·{" "}
                    {v.actorName} · {new Date(v.at).toLocaleString()}{" "}
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => download(brief, v)}
                    >
                      Download{" "}
                      {brief.issuedId === v.id ? "queue" : "historical"} brief
                    </button>
                  </p>
                ))}
                <details>
                  <summary>Brief history ({brief.history.length})</summary>
                  <ol>
                    {brief.history.map(({ command: c, actorName, at }) => (
                      <li key={c.operationId}>
                        {labels[c.kind]} · {c.team}{" "}
                        {c.replacement && "→ " + c.replacement} {c.reason} ·{" "}
                        {actorName} · {new Date(at).toLocaleString()}
                      </li>
                    ))}
                  </ol>
                </details>
              </>
            )}
            {edit && (
              <form key={edit + selected} onSubmit={save}>
                <strong>{labels[edit]}</strong>
                {edit === "start" && (
                  <>
                    {alliances.length > 0 && <label className="field">Fill from shared schedule
                      <select defaultValue="" onChange={event => {
                        const select = event.currentTarget;
                        const choice = alliances[Number(select.value)];
                        if (!select.value || !choice || !select.form) return;
                        const fields = select.form.elements;
                        (fields.namedItem("match") as HTMLInputElement).value = choice.match;
                        (fields.namedItem("alliance") as HTMLSelectElement).value = choice.alliance;
                        choice.teams.forEach((team, index) => {
                          (fields.namedItem("team" + (index + 1)) as HTMLInputElement).value = String(team);
                        });
                        select.value = "";
                      }}>
                        <option value="">Choose a match…</option>
                        {alliances.map((a, index) => <option key={a.match + a.alliance} value={index}>
                          {a.match} · {a.alliance} · {a.teams.join(", ")}
                        </option>)}
                      </select>
                    </label>}
                    <label className="field">
                      Match label
                      <input name="match" required maxLength={150} />
                    </label>
                    <label className="field">
                      Alliance color
                      <select name="alliance" aria-label="Alliance color">
                        <option>Red</option>
                        <option>Blue</option>
                      </select>
                    </label>
                    <details>
                      <summary>
                        Shared starting positions (viewed from the alliance
                        wall)
                      </summary>
                      {["Left", "Center", "Right"].map((name, i) => (
                        <label key={name} className="field">
                          Position {i + 1} name
                          <input
                            name={"position" + (i + 1)}
                            defaultValue={name}
                            maxLength={500}
                            required
                          />
                        </label>
                      ))}
                    </details>
                    {[1, 2, 3].map((i) => (
                      <label key={i} className="field">
                        Team {i} number
                        <input
                          name={"team" + i}
                          required
                          type="number"
                          min={1}
                          max={99999}
                        />
                      </label>
                    ))}
                  </>
                )}
                {brief &&
                  (edit === "confirm" ||
                    edit === "propose" ||
                    edit === "replace") && (
                    <label className="field">
                      Lineup team
                      <select
                        required
                        name="team"
                        aria-label="Lineup team"
                        value={team}
                        onChange={(e) => setTeam(e.target.value)}
                      >
                        <option value="">Choose team</option>
                        {brief.teams
                          .filter(
                            (n) =>
                              edit !== "confirm" ||
                              !brief.confirmations.some((c) => c.team === n),
                          )
                          .map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                      </select>
                    </label>
                  )}
                {edit === "propose" && team && brief && (
                  <div key={team}>
                    <label className="field">
                      Starting position (alliance wall perspective)
                      <select
                        required
                        name="start"
                        aria-label="Starting position"
                        defaultValue={
                          brief.plans.find((p) => String(p.team) === team)
                            ?.start ?? ""
                        }
                      >
                        <option value="">Choose a shared position</option>
                        {brief.positions.map((name, i) => (
                          <option key={i} value={i}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {(["opening", "role", "contingency"] as const).map(
                      (k, i) => (
                        <label className="field" key={k}>
                          {
                            [
                              "Autonomous opening",
                              "Match role",
                              "Fallback if the opening fails",
                            ][i]
                          }
                          <input
                            name={k}
                            defaultValue={
                              brief?.plans.find(
                                (p) => String(p.team) === team,
                              )?.[k] ?? ""
                            }
                            required
                            maxLength={500}
                          />
                        </label>
                      ),
                    )}
                  </div>
                )}
                {edit === "confirm" && (
                  <>
                    <label className="field">
                      Team representative confirming
                      <input name="contact" required maxLength={500} />
                    </label>
                    <label className="field">
                      Where or how confirmed
                      <input name="method" required maxLength={500} />
                    </label>
                  </>
                )}
                {edit === "issue" && (
                  <label className="field">
                    Queue note
                    <textarea required name="queueNote" maxLength={500} />
                  </label>
                )}
                {edit === "replace" && (
                  <label className="field">
                    Replacement team number
                    <input
                      name="replacement"
                      required
                      type="number"
                      min={1}
                      max={99999}
                    />
                  </label>
                )}
                {(edit === "reopen" || edit === "replace") && (
                  <label className="field">
                    Reason for change
                    <textarea name="reason" required maxLength={500} />
                  </label>
                )}
                <button className="secondary-action" type="submit">
                  Sign brief entry
                </button>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => begin()}
                >
                  Cancel
                </button>
              </form>
            )}
          </>
        )}
        <button
          type="button"
          disabled={Boolean(edit)}
          className="ghost-button"
          onClick={() => {
            begin();
            void load();
          }}
        >
          Refresh match briefs
        </button>
      </fieldset>
    </details>
  );
}
