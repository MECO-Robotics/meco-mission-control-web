import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Plus } from "lucide-react";
import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";

export interface TopbarAddMenuAction {
  icon?: ReactNode;
  label: string;
  onSelect: () => void;
}

interface WorkspaceTopbarAddMenuProps {
  actions: TopbarAddMenuAction[];
  ariaLabel: string;
  title: string;
  tutorialTarget?: string;
  portal?: boolean;
}

export function WorkspaceTopbarAddMenu({
  actions,
  ariaLabel,
  title,
  tutorialTarget,
  portal = true,
}: WorkspaceTopbarAddMenuProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const openAtEnd = useRef(false);
  const hasMenu = actions.length > 1;
  const primaryAction = actions[0];

  useEffect(() => {
    if (!isMenuOpen || !hasMenu) {
      return;
    }

    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    if (items?.length) items[openAtEnd.current ? items.length - 1 : 0].focus();
    openAtEnd.current = false;

    const dismissOnOutsidePointer = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) {
        return;
      }

      setIsMenuOpen(false);
    };

    document.addEventListener("pointerdown", dismissOnOutsidePointer);

    return () => {
      document.removeEventListener("pointerdown", dismissOnOutsidePointer);
    };
  }, [hasMenu, isMenuOpen]);

  const handleMenuToggle = () => {
    if (!hasMenu) {
      primaryAction.onSelect();
      return;
    }

    setIsMenuOpen((current) => !current);
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!hasMenu) return;
    if (event.key === "Escape" && isMenuOpen) {
      event.preventDefault();
      event.stopPropagation();
      setIsMenuOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "Tab" && isMenuOpen) {
      setIsMenuOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (!isMenuOpen) {
      openAtEnd.current = event.key === "ArrowUp" || event.key === "End";
      setIsMenuOpen(true);
      return;
    }
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
      (index + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
    items[next]?.focus();
  };

  if (!primaryAction) {
    return null;
  }

  const menu = (
    <div
      className="topbar-add-menu"
      data-open={isMenuOpen ? "true" : "false"}
      ref={menuRef}
      onKeyDown={handleMenuKeyDown}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsMenuOpen(false); }}
    >
      <button
        aria-expanded={hasMenu ? (isMenuOpen ? "true" : "false") : undefined}
        aria-haspopup={hasMenu ? "menu" : undefined}
        aria-label={ariaLabel}
        className="topbar-add-button topbar-add-menu-trigger secondary-action icon-button"
        data-tutorial-target={tutorialTarget}
        onClick={handleMenuToggle}
        ref={triggerRef}
        title={title}
        type="button"
      >
        <Plus aria-hidden="true" size={18.2} strokeWidth={3.6} />
      </button>

      {hasMenu ? (
        <div aria-label={title} className="topbar-add-menu-panel" role="menu">
          {actions.map((action) => (
            <button
              className="topbar-add-menu-item"
              key={action.label}
              tabIndex={-1}
              onClick={() => { setIsMenuOpen(false); triggerRef.current?.focus(); action.onSelect(); }}
              role="menuitem"
              type="button"
            >
              {action.icon ? <span aria-hidden="true" className="topbar-add-menu-icon">{action.icon}</span> : null}
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  return portal ? <AppTopbarSlotPortal slot="add">{menu}</AppTopbarSlotPortal> : menu;
}
