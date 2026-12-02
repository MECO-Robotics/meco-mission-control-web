import { apiBaseUrl } from "@/lib/auth/core/request";
import { getLocalWorkspaceGeneration, getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import type { MaterialTransactionPayload } from "@/types/payloads";

// Local tutorial and demo commands never leave the tab.
const localRetries = new Map<string, MaterialTransactionPayload>();

export function materialTransactionRetry(accountId: string | null, materialId: string) {
  const local = getLocalWorkspaceMode();
  const scope = JSON.stringify(local ? [local, getLocalWorkspaceGeneration(), materialId] : [apiBaseUrl, accountId, materialId]);
  const prefix = `meco.stock-retry.v1:${scope}:`;
  return {
    read(): MaterialTransactionPayload | null {
      if (local) return localRetries.get(prefix) ?? null;
      const storage = window.localStorage;
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        const payload = JSON.parse(storage.getItem(key)!) as MaterialTransactionPayload;
        if (payload?.operationId !== key.slice(prefix.length) || typeof payload.reason !== "string" || !Number.isFinite(payload.quantity)) {
          throw new Error("The saved stock retry could not be read. Check the movement history before recording more stock.");
        }
        return payload;
      }
      return null;
    },
    save(payload: MaterialTransactionPayload) {
      if (local) localRetries.set(prefix, payload);
      else window.localStorage.setItem(prefix + payload.operationId, JSON.stringify(payload));
    },
    remove(operationId: string) {
      if (local) {
        if (localRetries.get(prefix)?.operationId === operationId) localRetries.delete(prefix);
      } else window.localStorage.removeItem(prefix + operationId);
    },
  };
}
