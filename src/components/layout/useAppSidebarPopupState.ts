import { useEffect, useRef, useState } from "react";

const POPUP_VERTICAL_MARGIN = 8;

function clampPopupTop(
  popupElement: HTMLDivElement | null,
  preferredTop: number,
) {
  if (!popupElement || typeof window === "undefined") {
    return preferredTop;
  }

  const popupHeight = popupElement.getBoundingClientRect().height;
  const minimumTop = POPUP_VERTICAL_MARGIN;
  const maximumTop = Math.max(minimumTop, window.innerHeight - popupHeight - POPUP_VERTICAL_MARGIN);

  return Math.min(Math.max(preferredTop, minimumTop), maximumTop);
}

export function useAppSidebarPopupState() {
  const sidebarShellRef = useRef<HTMLDivElement | null>(null);
  const seasonPopupRef = useRef<HTMLDivElement | null>(null);
  const seasonTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [seasonPopupTop, setSeasonPopupTop] = useState(0);
  const [seasonPopupLeft, setSeasonPopupLeft] = useState(0);
  const [isSeasonPopupOpen, setIsSeasonPopupOpen] = useState(false);

  useEffect(() => {
    if (!isSeasonPopupOpen) {
      return;
    }

    seasonPopupRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();

    const handlePointerDown = (event: MouseEvent) => {
      const targetNode = event.target;
      if (!(targetNode instanceof Node)) {
        return;
      }

      if (seasonPopupRef.current?.contains(targetNode)) {
        return;
      }

      if (seasonTriggerRef.current?.contains(targetNode)) {
        return;
      }

      setIsSeasonPopupOpen(false);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsSeasonPopupOpen(false);
        seasonTriggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isSeasonPopupOpen]);

  useEffect(() => {
    if (!isSeasonPopupOpen) {
      return;
    }

    const clampedTop = clampPopupTop(seasonPopupRef.current, seasonPopupTop);
    if (Math.abs(clampedTop - seasonPopupTop) > 0.5) {
      setSeasonPopupTop(clampedTop);
    }
  }, [isSeasonPopupOpen, seasonPopupTop]);

  return {
    isSeasonPopupOpen,
    seasonPopupRef,
    seasonPopupTop,
    seasonPopupLeft,
    seasonTriggerRef,
    setIsSeasonPopupOpen,
    setSeasonPopupTop,
    setSeasonPopupLeft,
    sidebarShellRef,
  };
}
