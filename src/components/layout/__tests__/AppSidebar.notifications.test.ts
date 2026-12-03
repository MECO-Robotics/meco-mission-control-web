import { AppSidebarNotificationButton } from "../sidebar/AppSidebarNotificationButton";
import { renderSidebar, signedInUser } from "./AppSidebar.testUtils";

jest.mock("../sidebar/AppSidebarNotificationButton", () => ({
  AppSidebarNotificationButton: jest.fn(jest.requireActual("../sidebar/AppSidebarNotificationButton").AppSidebarNotificationButton),
}));

it("delegates the notification button to the workspace toast queue", () => {
  const onToggleNotificationQueue = jest.fn();
  const markup = renderSidebar("home", {
    notificationCount: 2, isNotificationQueueOpen: true, onToggleNotificationQueue, sessionUser: signedInUser,
  });

  expect(markup).toMatch(/<button(?=[^>]*aria-label="Notifications \(2\)")(?=[^>]*aria-expanded="true")(?=[^>]*data-active="true")[^>]*>/);
  expect(markup).not.toContain("sidebar-notification-queue");
  expect(markup).not.toContain("sidebar-notification-tray");
  const button = jest.mocked(AppSidebarNotificationButton).mock.results[0].value;
  button.props.onClick();
  expect(onToggleNotificationQueue).toHaveBeenCalledTimes(1);
});
