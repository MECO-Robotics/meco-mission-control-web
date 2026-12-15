import { formatTaskStatusLabel } from "../model/workspaceOptions";
import type { DropdownOption } from "../model/workspaceTypes";
import { TASK_STATUS_ORDER } from "./taskStatusOrder";
import { TaskStatusLogo } from "./TaskStatusLogo";

export const TASK_SIGNAL_OPTIONS: DropdownOption[] = TASK_STATUS_ORDER.map(signal => ({
  id: signal,
  name: formatTaskStatusLabel(signal),
  icon: <TaskStatusLogo compact signal={signal} />,
}));
