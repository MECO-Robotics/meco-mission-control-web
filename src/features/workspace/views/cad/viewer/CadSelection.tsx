import { taskPartPlacement } from "@/lib/appUtils/taskTargets/normalization";
import type { CadLink, DemoAssembly } from "./demoAssembly";

export function CadSelection({ assembly, link }: { assembly: DemoAssembly; link: CadLink }) {
  const { part, instance } = link;
  const { records, openPart, openTask } = assembly;
  const { subsystemId, mechanismId } = taskPartPlacement(instance);
  const subsystem = records.subsystems.find(row => row.id === subsystemId);
  const mechanism = records.mechanisms.find(row => row.id === mechanismId);
  const placement = [subsystem?.name, mechanism?.name].filter(Boolean).join(" / ");
  const direct = records.tasks.filter(task => task.partInstanceIds.includes(instance.id));
  const tasks = direct.length ? direct : records.tasks.filter(task =>
    mechanismId ? task.mechanismIds.includes(mechanismId) : subsystemId && task.subsystemIds.includes(subsystemId));
  return <div className="cad-selection">
    <button type="button" className="secondary-action" onClick={() => openPart(instance)}>
      {part.partNumber} · {part.name} · revision {part.revision}
    </button>
    <span>Occurrence {instance.id.slice("step-occurrence-".length)} · {placement ? (instance.location.kind === "installed" ? "Installed" : "Planned") + " · " + placement : "Unplaced"}</span>
    {tasks.length > 0 && <details>
      <summary>{direct.length ? "Part" : mechanismId ? "Mechanism" : "Subsystem"} tasks ({tasks.length})</summary>
      {tasks.map(task => <button key={task.id} className="secondary-action" type="button" onClick={() => openTask(task)}>{task.title}</button>)}
    </details>}
  </div>;
}
