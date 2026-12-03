import { useRef, useEffect } from "react";
import { AppSidebarNotificationButton } from "../sidebar/AppSidebarNotificationButton";

jest.mock("react", () => ({ ...jest.requireActual("react"), useState: jest.fn(), useRef: jest.fn(), useEffect: jest.fn() }));

it("previews notifications on hover, closes an unpinned preview, and leaves a clicked queue open", () => {
  let isOpen = false;
  const onToggle = () => { isOpen = !isOpen; };
  const refs: { current: boolean }[] = [];
  const render = () => {
    let index = 0;
    jest.mocked(useRef).mockImplementation(() => {
      refs[index] ??= { current: false };
      return refs[index++];
    });
    jest.mocked(useEffect).mockImplementation(effect => { effect(); });
    return AppSidebarNotificationButton({ isOpen, notificationCount: 2, onToggle }).props;
  };

  let button = render();
  button.onFocus?.();
  expect(isOpen).toBe(false);
  button.onMouseEnter();
  expect(isOpen).toBe(true);
  render().onMouseLeave();
  expect(isOpen).toBe(false);
  render().onMouseEnter();
  render().onBlur();
  expect(isOpen).toBe(false);
  render().onMouseEnter();
  button = render();
  button.onClick();
  button.onMouseLeave();
  button.onBlur();
  expect(isOpen).toBe(true);
  button.onClick();
  expect(isOpen).toBe(false);

  button = render();
  button.onMouseEnter();
  button.onMouseLeave();
  expect(isOpen).toBe(true);
  render();
  expect(isOpen).toBe(false);
});
