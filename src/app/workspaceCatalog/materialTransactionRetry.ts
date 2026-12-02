import { apiBaseUrl } from "@/lib/auth/core/request";
import { DEMO_STOCK_RETRY_PREFIX, getLocalWorkspaceMode, getTutorialStockRetries } from "@/lib/localWorkspace/session";
import type { MaterialTransactionPayload } from "@/types/payloads";

export function materialTransactionRetry(accountId: string | null, materialId: string) {
  const demo = getLocalWorkspaceMode() === "demo";
  const tutorial = getTutorialStockRetries();
  const storageForWorkspace = () => demo ? window.sessionStorage : window.localStorage;
  const scope = JSON.stringify([apiBaseUrl, accountId, materialId]);
  const prefix = demo ? DEMO_STOCK_RETRY_PREFIX + JSON.stringify(materialId) + ":" : `meco.stock-retry.v1:${scope}:`;
  return {
    read(): MaterialTransactionPayload | null {
      if (tutorial) return tutorial.get(materialId) ?? null;
      const storage = storageForWorkspace();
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
      if (tutorial) tutorial.set(materialId, payload);
      else storageForWorkspace().setItem(prefix + payload.operationId, JSON.stringify(payload));
    },
    remove(operationId: string) {
      if (tutorial) {
        if (tutorial.get(materialId)?.operationId === operationId) tutorial.delete(materialId);
      } else storageForWorkspace().removeItem(prefix + operationId);
    },
  };
}
