import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { NAVIGATION_SECTION_LABELS, type NavigationSection, type NavigationSubItemId, type NavigationTarget } from "@/lib/workspaceNavigation";
import { SidebarItem, type SidebarItemConfig } from "./sidebar/SidebarItem";

export type SidebarSubItemModel = SidebarItemConfig;

interface SidebarSectionModel {
  section: NavigationSection;
  subItems: SidebarSubItemModel[];
}

interface AppSidebarSectionsProps {
  tutorial: boolean;
  activeSubItemId: NavigationSubItemId | null;
  isCollapsed: boolean;
  onSubItemSelect: (target: NavigationTarget) => void;
  onDisabledSubItemSelect: () => void;
  sectionModels: SidebarSectionModel[];
}

export function AppSidebarSections({
  tutorial,
  activeSubItemId,
  isCollapsed,
  onSubItemSelect,
  onDisabledSubItemSelect,
  sectionModels,
}: AppSidebarSectionsProps) {
  const [open, setOpen] = useState<NavigationSection | "closed" | null>(null);
  return sectionModels.map(({ section, subItems: entries }) => {
    const subItems = tutorial ? entries : entries.filter(item => !item.isDisabled);
    if (!subItems.length) return null;
    const label = NAVIGATION_SECTION_LABELS[section];
    const active = subItems.some(item => item.id === activeSubItemId);
    const grouped = subItems.length > 1 && !isCollapsed && !tutorial;
    const expanded = open === section || (open === null && active);
    const Chevron = expanded ? ChevronDown : ChevronRight;
    const Icon = subItems[0].icon;
    return (
      <section className="sidebar-section-group" aria-label={label} key={section}>
        {grouped && (
          <button type="button" className="sidebar-nav-item" aria-expanded={expanded}
            onClick={() => setOpen(expanded ? "closed" : section)}>
            <span className="sidebar-nav-item-icon"><Icon size={14} /></span>
            <span className="sidebar-nav-item-label">{label}</span>
            <Chevron aria-hidden size={14} />
          </button>
        )}
        {(!grouped || expanded) && subItems.map(item => (
          <SidebarItem key={item.id} config={item} isActive={activeSubItemId === item.id}
            activeViewId={activeSubItemId ?? ""} isCollapsed={isCollapsed}
            onSelect={config => { setOpen(null); onSubItemSelect(config.target); }}
            onDisabledSelect={onDisabledSubItemSelect} />
        ))}
      </section>
    );
  });
}
