import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

export function KanbanProjectGroup({ label, accentColor, heading: Heading = "h2", children }: { label: string; accentColor?: string; heading?: "h2" | "h3"; children: (isCompact: boolean) => ReactNode }) {
  const [isCompact, setIsCompact] = useState(false);
  const lanesId = useId();
  const Chevron = isCompact ? ChevronRight : ChevronDown;

  return (
    <section aria-label={label} className="kanban-project-group">
      <Heading className="kanban-project-label" style={accentColor ? { "--kanban-project-accent": accentColor } as CSSProperties : undefined}>
        <button
          aria-controls={lanesId}
          aria-label={`Compact ${label} swimlanes`}
          aria-pressed={isCompact}
          className="kanban-project-toggle"
          onClick={() => setIsCompact((current) => !current)}
          type="button"
        >
          <span><Chevron aria-hidden="true" size={14} />{label}</span>
        </button>
      </Heading>
      <div className="kanban-project-lanes" id={lanesId}>{children(isCompact)}</div>
    </section>
  );
}
