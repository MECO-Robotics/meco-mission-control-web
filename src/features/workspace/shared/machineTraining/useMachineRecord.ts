import { WorkspaceSessionExpiry } from "../WorkspaceSessionExpiry";
import { useContext, useRef, useState } from "react";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";

export type Level = "exposure" | "supervised" | "independent" | "revoked";
export const levelLabels: Record<Level, string> = { exposure: "Introduction", supervised: "Supervised use", independent: "Independent use", revoked: "Revoked" };
export interface Qualification {
  id: string; memberId: string; machineId: string; machineName: string; level: Level;
  evidence: string; actorName: string; recordedAt: string;
}
export interface Pairing { machineId: string; operatorId: string; supervisorId: string | null;
  id: string; machineName: string; operatorName: string; supervisorName: string | null; actorName: string; recordedAt: string;
}
export interface MachinesProps { machines: { id: string; name: string; location: string }[] }

export function useMachineRecord<T>(path: string) {
  const onUnauthorized = useContext(WorkspaceSessionExpiry);
  const [data, setData] = useState<T>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const retry = useRef({ signature: "", key: "" });
  async function load(command?: object, commandPath = path) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    setMessage("");
    if (!command) setData(undefined);
    let acknowledged = false;
    try {
      if (command) {
        const signature = JSON.stringify(command);
        if (retry.current.signature !== signature) retry.current = { signature, key: createClientOperationId() };
        await requestItem(commandPath, "POST", { ...command, operationId: retry.current.key }, onUnauthorized);
        acknowledged = true;
        setData(undefined);
      }
      setData(await requestApi<T>(path, {}, onUnauthorized));
      retry.current = { signature: "", key: "" };
      return true;
    } catch (error) {
      setMessage((acknowledged ? "Saved. Refresh to see the current record. " : "") + (error instanceof Error ? error.message : "Request failed."));
      return acknowledged;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { data, message, busy, load };
}
