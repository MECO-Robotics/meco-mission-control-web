import { useState } from "react";
import { inventoryLabelUrl } from "@/lib/workspaceNavigation";
import type { MaterialRecord } from "@/types/recordsInventory";

export function InventoryLabel({ item }: { item: MaterialRecord }) {
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");
  const url = inventoryLabelUrl(window.location.origin, item);
  async function download() {
    setStatus("busy");
    try {
      const { toCanvas } = await import("qrcode");
      const code = await toCanvas(url, { width: 640, margin: 4 });
      const label = document.createElement("canvas");
      label.width = code.width;
      label.height = code.height + 116;
      const context = label.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      context.fillStyle = "white";
      context.fillRect(0, 0, label.width, label.height);
      context.drawImage(code, 0, 0);
      context.fillStyle = "black";
      context.textAlign = "center";
      context.font = "bold 38px sans-serif";
      context.fillText(item.name, label.width / 2, code.height + 32, label.width - 32);
      context.font = "30px sans-serif";
      context.fillText(item.location, label.width / 2, code.height + 80, label.width - 32);
      const link = document.createElement("a");
      link.href = label.toDataURL();
      link.download = `${item.name}-label.png`;
      link.click();
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }
  return <div className="field modal-wide">
    <button type="button" className="secondary-action" disabled={status === "busy"} onClick={download}>
      {status === "busy" ? "Preparing label…" : "Download QR label"}
    </button>
    <small>Scanners need access to {window.location.origin}. Use a shared address before printing.</small>
    {status === "error" && <span role="alert">Could not prepare this label. Try again.</span>}
  </div>;
}
