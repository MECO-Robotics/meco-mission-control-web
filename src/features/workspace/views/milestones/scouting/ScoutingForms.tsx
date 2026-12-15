import { useState } from "react";
import { useMachineRecord } from "@/features/workspace/shared/machineTraining/useMachineRecord";

type Metric = {
  id: string;
  label: string;
  kind: "count" | "measurement";
  unit: string;
  definition: string;
};
export type FormVersion = { id: string; title: string; metrics: Metric[] };
type Version = FormVersion & { actorName: string; at: string };
type Desk = {
  canManage: boolean;
  versions: Version[];
  library: (FormVersion & { event: string; season: string })[];
  readings: {
    version: string;
    metric: string;
    value: number;
    team: number;
    match: string;
    matchKey: string;
    scout: string;
  }[];
};
function newMetric(): Metric {
  return {
    id:
      "metric-" +
      Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) =>
        v.toString(16).padStart(2, "0"),
      ).join(""),
    label: "",
    kind: "count",
    unit: "count",
    definition: "",
  };
}
export function ScoutingForms({ path }: { path: string }) {
  const { data, load, busy, message } = useMachineRecord<Desk>(path + "/forms");
  const [editing, edit] = useState(false),
    [title, setTitle] = useState(""),
    [metrics, setMetrics] = useState<Metric[]>([]),
    [previous, setPrevious] = useState<string | null>(null);
  const [template, setTemplate] = useState(""),
    [metric, setMetric] = useState(""),
    [team, setTeam] = useState("");
  const published = new Map(
    data?.library.flatMap((v) => v.metrics.map((m) => [m.id, m] as const)),
  );
  const localMetrics = new Map(
    data?.versions.flatMap((v) => v.metrics.map((m) => [m.id, m] as const)),
  );
  function change(id: string, patch: Partial<Metric>) {
    setMetrics((rows) =>
      rows.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    );
  }
  function begin() {
    const current = data?.versions.at(-1);
    setPrevious(current?.id ?? null);
    setTitle("");
    setTemplate(current?.id ?? "");
    setMetrics(current?.metrics ?? []);
    edit(true);
  }
  const measurements =
    data?.readings.filter(
      (r) => r.metric === metric && (!team || r.team === Number(team)),
    ) ?? [];
  return (
    <details
      onToggle={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.open && !editing)
          void load();
      }}
    >
      <summary>Scouting form revisions</summary>
      {busy && <p role="status">Updating forms…</p>}
      {message && <p role="alert">{message}</p>}
      <fieldset disabled={busy}>
        <legend>Event worksheets</legend>
        {data && (
          <>
            <p>
              New worksheets use{" "}
              {data.versions.at(-1)?.title ?? "the standard match fields"}.
              Issued worksheets keep their original revision.
            </p>
            {data.canManage && !editing && (
              <button
                type="button"
                className="secondary-action"
                onClick={begin}
              >
                Publish a form revision
              </button>
            )}
            {editing && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await load({ previousId: previous, title, metrics }))
                    edit(false);
                }}
              >
                <label className="field">
                  Reuse published form
                  <select
                    aria-label="Reuse published form"
                    value={template}
                    onChange={(e) => {
                      const v = data.library.find(
                        (f) => f.id === e.target.value,
                      );
                      setTemplate(v?.id ?? "");
                      setMetrics(v?.metrics ?? []);
                    }}
                  >
                    <option value="">Start with standard fields</option>
                    {data.library.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.season} · {v.event} · {v.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Revision name
                  <input
                    required
                    maxLength={80}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                {metrics.map((m, i) => (
                  <fieldset key={m.id}>
                    <legend>{m.label || "Metric " + (i + 1)}</legend>
                    {published.has(m.id) ? (
                      <p>
                        {m.kind} · {m.unit} · {m.definition}
                      </p>
                    ) : (
                      <>
                        <label className="field">
                          Metric name
                          <input
                            required
                            maxLength={80}
                            value={m.label}
                            onChange={(e) =>
                              change(m.id, { label: e.target.value })
                            }
                          />
                        </label>
                        <label className="field">
                          Measure type
                          <select
                            aria-label="Measure type"
                            value={m.kind}
                            onChange={(e) =>
                              change(m.id, {
                                kind: e.target.value as Metric["kind"],
                              })
                            }
                          >
                            <option value="count">Whole count</option>
                            <option value="measurement">
                              Numeric measurement
                            </option>
                          </select>
                        </label>
                        <label className="field">
                          Unit
                          <input
                            required
                            maxLength={80}
                            value={m.unit}
                            onChange={(e) =>
                              change(m.id, { unit: e.target.value })
                            }
                          />
                        </label>
                        <label className="field">
                          What the scout measures
                          <textarea
                            required
                            maxLength={250}
                            value={m.definition}
                            onChange={(e) =>
                              change(m.id, { definition: e.target.value })
                            }
                          />
                        </label>
                      </>
                    )}
                    <button
                      className="ghost-button"
                      type="button"
                      onClick={() =>
                        setMetrics((rows) =>
                          rows.filter((row) => row.id !== m.id),
                        )
                      }
                    >
                      Remove metric
                    </button>
                  </fieldset>
                ))}
                {metrics.length < 16 &&
                  [...published.keys()].some(
                    (id) => !metrics.some((m) => m.id === id),
                  ) && (
                    <label className="field">
                      Add an existing measure
                      <select
                        aria-label="Add an existing measure"
                        value=""
                        onChange={(e) => {
                          const selected = published.get(e.target.value);
                          if (selected)
                            setMetrics((rows) => [...rows, selected]);
                        }}
                      >
                        <option value="">Choose a compatible measure</option>
                        {[...published.values()]
                          .filter(
                            (m) =>
                              !metrics.some((existing) => existing.id === m.id),
                          )
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label} · {m.unit} · {m.definition}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                {metrics.length < 16 && (
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() => setMetrics((rows) => [...rows, newMetric()])}
                  >
                    Add new metric
                  </button>
                )}
                <button
                  className="secondary-action"
                  type="submit"
                  disabled={!metrics.length}
                >
                  Sign and publish
                </button>
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => edit(false)}
                >
                  Cancel
                </button>
              </form>
            )}
            {data.versions.length > 0 && (
              <details>
                <summary>Published revisions ({data.versions.length})</summary>
                <ol>
                  {data.versions.map((v) => (
                    <li key={v.id}>
                      {v.title} · {v.actorName} ·{" "}
                      {new Date(v.at).toLocaleString()}
                      <ul>
                        {v.metrics.map((m) => (
                          <li key={m.id}>
                            {m.label} ({m.unit}) · {m.definition}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              </details>
            )}
            {data.readings.length > 0 && (
              <details>
                <summary>Compare compatible measurements</summary>
                <label className="field">
                  Metric definition
                  <select
                    aria-label="Metric definition"
                    value={metric}
                    onChange={(e) => setMetric(e.target.value)}
                  >
                    <option value="">Choose a measure</option>
                    {[...localMetrics.values()].map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} · {m.unit} · {m.definition}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Team number (optional)
                  <input
                    type="number"
                    min={1}
                    max={99999}
                    value={team}
                    onChange={(e) => setTeam(e.target.value)}
                  />
                </label>
                {metric && (
                  <>
                    {!measurements.length && (
                      <p>No readings match this measure and team.</p>
                    )}
                    <ul>
                      {data.versions
                        .filter((v) => v.metrics.some((m) => m.id === metric))
                        .map((v) => {
                          const rows = measurements.filter(
                            (r) => r.version === v.id,
                          );
                          const matches = new Set(
                            rows.map((r) =>
                              JSON.stringify([r.team, r.matchKey]),
                            ),
                          );
                          const sorted = rows
                              .map((r) => r.value)
                              .sort((a, b) => a - b),
                            middle = Math.floor(sorted.length / 2);
                          const median = sorted.length
                            ? sorted.length % 2
                              ? sorted[middle]
                              : (sorted[middle - 1] + sorted[middle]) / 2
                            : null;
                          return (
                            <li key={v.id}>
                              {v.title} · {rows.length} scout readings ·{" "}
                              {matches.size} distinct team/match observations
                              {median !== null &&
                                " · Median per scout reading " +
                                  median +
                                  " " +
                                  localMetrics.get(metric)?.unit}
                              {rows.length > 0 && (
                                <details>
                                  <summary>Match values</summary>
                                  <ul>
                                    {rows.map((r, i) => (
                                      <li key={i}>
                                        {r.match} · Team {r.team} · {r.value}{" "}
                                        {localMetrics.get(metric)?.unit} ·{" "}
                                        {r.scout}
                                      </li>
                                    ))}
                                  </ul>
                                </details>
                              )}
                            </li>
                          );
                        })}
                    </ul>
                  </>
                )}
              </details>
            )}
          </>
        )}
        <button
          className="ghost-button"
          disabled={editing}
          type="button"
          onClick={() => void load()}
        >
          Refresh forms
        </button>
      </fieldset>
    </details>
  );
}
