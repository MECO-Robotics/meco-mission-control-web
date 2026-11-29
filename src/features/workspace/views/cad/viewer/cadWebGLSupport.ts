import { useMemo } from "react";

export function supportsCadWebGL(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const context = document.createElement("canvas").getContext("webgl2", {
      powerPreference: "default",
      failIfMajorPerformanceCaveat: false,
    });
    if (!context) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function useCadWebGLSupport() {
  return useMemo(() => supportsCadWebGL(), []);
}
