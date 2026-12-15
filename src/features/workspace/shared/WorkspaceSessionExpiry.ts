import { createContext } from "react";

// Nested record editors share the active shell's session-expiry transition.
export const WorkspaceSessionExpiry = createContext<(() => void) | undefined>(undefined);
