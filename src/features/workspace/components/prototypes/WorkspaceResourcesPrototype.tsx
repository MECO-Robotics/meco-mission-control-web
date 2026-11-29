import type { InventoryViewTab, ViewTab } from "@/lib/workspaceNavigation";
import type { CSSProperties } from "react";
import { PrototypeLines, PrototypeRows, PrototypeSurface } from "./PrototypePrimitives";

function ResourceTable({ columns = 5, rows = 6 }: { columns?: number; rows?: number }) {
  return <div className="resource-table-prototype" style={{ "--resource-columns": columns } as CSSProperties}>
    <div className="resource-table-prototype-head">{Array.from({ length: columns }, (_, index) => <PrototypeLines count={1} key={index} />)}</div>
    {Array.from({ length: rows }, (_, index) => <div className="resource-table-prototype-row" key={index}>
      {Array.from({ length: columns }, (_, column) => <div className={column === 0 ? "primary-cell" : ""} key={column}>{column === 0 ? <PrototypeLines count={2} /> : column === columns - 1 ? <span className="view-prototype-chip" /> : <PrototypeLines count={1} />}</div>)}
    </div>)}
  </div>;
}

function InventoryPrototype({ view }: { view: InventoryViewTab }) {
  if (view === "parts") return <PrototypeSurface className="resource-prototype parts-inventory-prototype"><aside><PrototypeLines count={2} /><PrototypeRows count={6} /></aside><div><PrototypeLines count={2} /><ResourceTable columns={4} rows={5} /></div></PrototypeSurface>;
  if (view === "part-mappings") return <PrototypeSurface className="resource-prototype part-mapping-prototype"><div><PrototypeLines count={2} /><PrototypeRows count={5} /></div><div className="part-mapping-prototype-links">{Array.from({ length: 5 }, (_, index) => <span key={index} />)}</div><div><PrototypeLines count={2} /><PrototypeRows count={5} /></div></PrototypeSurface>;
  if (view === "purchases") return <PrototypeSurface className="resource-prototype purchases-prototype"><ResourceTable columns={6} rows={6} /><div className="purchase-stage-prototype">{Array.from({ length: 4 }, (_, index) => <div key={index}><span /><PrototypeLines count={2} /></div>)}</div></PrototypeSurface>;
  return <PrototypeSurface className={`resource-prototype materials-prototype materials-prototype-${view}`}><ResourceTable columns={5} rows={7} /></PrototypeSurface>;
}

function RisksPrototype() {
  return <PrototypeSurface className="resource-prototype risks-prototype">
    <div className="risk-charts-prototype"><section><PrototypeLines count={2} /><div className="risk-chart-area-prototype">{Array.from({ length: 4 }, (_, index) => <div key={index}><span /><div><i /><i /><i /></div><b /></div>)}</div></section><section><PrototypeLines count={2} /><div className="risk-deadline-prototype">{Array.from({ length: 4 }, (_, index) => <div key={index}><span /><i /><i /></div>)}</div></section></div>
    <div className="risk-queue-prototype"><div className="risk-queue-prototype-head"><PrototypeLines count={2} /><PrototypeLines count={1} /></div>{Array.from({ length: 5 }, (_, index) => <div className="risk-queue-prototype-row" key={index}><span className={`risk-signal-prototype signal-${index % 3}`} /><div><PrototypeLines count={2} /><span /></div><span className="view-prototype-chip" /></div>)}</div>
  </PrototypeSurface>;
}

function DocumentsPrototype() {
  return <PrototypeSurface className="resource-prototype documents-prototype">
    <div className="document-table-prototype-head">{Array.from({ length: 5 }, (_, index) => <PrototypeLines count={1} key={index} />)}</div>
    {Array.from({ length: 7 }, (_, index) => <div className="document-table-prototype-row" key={index}><span className="document-type-prototype" /><div><PrototypeLines count={2} /></div><PrototypeLines count={1} /><span className="view-prototype-chip" /><PrototypeLines count={1} /></div>)}
  </PrototypeSurface>;
}

export function WorkspaceResourcesPrototype({ view, inventoryView }: { view: ViewTab; inventoryView: InventoryViewTab }) {
  if (view === "inventory") return <InventoryPrototype view={inventoryView} />;
  if (view === "risks") return <RisksPrototype />;
  if (view === "documents") return <DocumentsPrototype />;
  return <InventoryPrototype view={inventoryView} />;
}
