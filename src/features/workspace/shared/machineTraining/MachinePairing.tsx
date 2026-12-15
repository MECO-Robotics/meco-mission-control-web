import { ShopAppointments } from "./ShopAppointments";
import { useState } from "react";
import type { TaskRecord } from "@/types/recordsExecution";
import { levelLabels, useMachineRecord, type Qualification, type Pairing, type MachinesProps } from "./useMachineRecord";

export function MachinePairing({ task, machines, members }: MachinesProps & { task: TaskRecord; members: { id: string; name: string }[] }) {
  const { data, message, busy, load } = useMachineRecord<{ items: Pairing[]; qualifications: Qualification[]; canSign: boolean; issue: string | null }>("/tasks/" + encodeURIComponent(task.id) + "/machine-pairing");
  const [machine, setMachine] = useState("");
  const [operator, setOperator] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const latest = new Map(data?.qualifications.filter(row => row.machineId === machine).map(row => [row.memberId, row]));
  const operators = members.filter(person => [task.ownerId, ...task.assigneeIds].includes(person.id) && ["independent", "supervised"].includes(latest.get(person.id)?.level ?? ""));
  const supervisors = members.filter(person => person.id !== operator && [task.mentorId, task.ownerId, ...task.assigneeIds].includes(person.id) && latest.get(person.id)?.level === "independent");
  const selectedOperator = operators.find(person => person.id === operator);
  const current = data?.items.at(-1);
  return <details className="task-details-section-collapse modal-wide" onToggle={event => { if (event.target === event.currentTarget && event.currentTarget.open) { setOperator(""); setSupervisor(""); void load(); } }}>
    <summary>Machine operator pairing</summary>
    {busy && <p role="status">Checking current records…</p>}
    {message && <p role="alert">{message}</p>}
    {data && <>
      {current ? <p>{current.machineName} · {current.operatorName} · {current.supervisorName ? "Supervised by " + current.supervisorName : "Independent use"}</p> : <p>No machine operator pairing recorded.</p>}
      {data.issue && <p role="alert">{data.issue}</p>}
      {data.items.length > 0 && <details><summary>Pairing history</summary><ol>{data.items.slice().reverse().map(row => <li key={row.id}>
        {row.machineName} · {row.operatorName} · {row.supervisorName ?? "Independent"} · {row.actorName} · {new Date(row.recordedAt).toLocaleString()}
      </li>)}</ol></details>}
      {data.canSign && <fieldset disabled={busy} className="task-details-section-grid">
        <label className="field">Machine<select value={machine} onChange={event => { setMachine(event.target.value); setOperator(""); setSupervisor(""); }}>
          <option value="">Select a tool record</option>{machines.map(item => <option key={item.id} value={item.id}>{item.name}{item.location && " · " + item.location}</option>)}
        </select></label>
        <label className="field">Assigned operator<select value={operator} onChange={event => { setOperator(event.target.value); setSupervisor(""); }}>
          <option value="">Select an operator</option>{operators.map(person => <option key={person.id} value={person.id}>{person.name} · {levelLabels[latest.get(person.id)!.level]}</option>)}
        </select></label>
        {machine && !operators.length && <p>Assign an operator with supervised or independent qualification on this machine.</p>}
        <label className="field">Qualified supervisor<select value={supervisor} onChange={event => setSupervisor(event.target.value)}>
          <option value="">{latest.get(operator)?.level === "independent" ? "Independent use" : "Select a supervisor"}</option>
          {supervisors.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select></label>
        {selectedOperator && latest.get(operator)?.level === "supervised" && !supervisors.length &&
          <p>Assign an independently qualified member to the task as its mentor, owner or assignee to supervise this operator.</p>}
        <button className="secondary-action" type="button" disabled={!selectedOperator || (supervisor ? !supervisors.some(person => person.id === supervisor) : latest.get(operator)?.level !== "independent")} onClick={async () => {
          if (await load({ machineId: machine, operatorId: operator, supervisorId: supervisor || null, previousId: current?.id ?? null, operatorSignoff: latest.get(operator)?.id, supervisorSignoff: latest.get(supervisor)?.id ?? null })) { setOperator(""); setSupervisor(""); }
        }}>Record pairing</button>
      </fieldset>}
    </>}
    <ShopAppointments taskId={task.id} />
    <button className="ghost-button" type="button" disabled={busy} onClick={() => { setOperator(""); setSupervisor(""); void load(); }}>Refresh pairing</button>
  </details>;
}
