import { useEffect, useRef, useState } from "react";
import { useInteractiveTutorialLifecycleInteractions } from "../useInteractiveTutorialLifecycleInteractions";
import type { InteractiveTutorialStepCompletionContext } from "../interactiveTutorialTypes";

jest.mock("react", () => ({ useEffect: jest.fn(), useState: jest.fn(), useRef: jest.fn() }));

test("Escape closes the tutorial and prevents its default key action", () => {
  const windowEvents = new EventTarget();
  const onClose = jest.fn();
  const cleanups: Array<() => void> = [];
  jest.mocked(useEffect).mockImplementation((effect) => {
    const cleanup = effect();
    if (cleanup) cleanups.push(cleanup);
  });
  jest.mocked(useState).mockReturnValue([null, jest.fn()]);
  jest.mocked(useRef).mockReturnValue({ current: null });
  Object.assign(globalThis, { document: new EventTarget(), window: windowEvents });
  try {
    useInteractiveTutorialLifecycleInteractions({
      currentStep: { id: "season", title: "Season", instruction: "Select a season", selector: ".target" },
      stepCompletionContext: {} as InteractiveTutorialStepCompletionContext,
      tutorialSeasonName: null, tutorialProjectName: null, onAdvance: jest.fn(), onClose,
      targetRef: { current: null }, stepBaselineLabelRef: { current: null },
    });
    const escape = Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" });
    windowEvents.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  } finally {
    cleanups.forEach((cleanup) => cleanup());
    Reflect.deleteProperty(globalThis, "document");
    Reflect.deleteProperty(globalThis, "window");
  }
});
