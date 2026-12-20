import { useEffect, useRef, useState, type ReactNode } from "react";

export function PhotoTextField({ label, children }: { label: string; children: (text: string) => ReactNode }) {
  const [status, setStatus] = useState("");
  const [text, setText] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function read(file: File) {
    pending.current?.abort();
    setText("");
    if (file.size > 15 * 1024 * 1024) {
      setStatus("Choose an image smaller than 15 MB.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setStatus("Reading on this device…");
    try {
      const { scanPhoto } = await import("./scanPhoto");
      const result = await scanPhoto(file, controller.signal);
      if (controller.signal.aborted) return;
      setText(result);
      setStatus("");
    } catch {
      if (!controller.signal.aborted) setStatus("Could not read this photo. Try a clearer image or enter details manually.");
    }
  }
  return (
    <>
      <label className="field">{label} (processed on this device)
        <input type="file" accept="image/*" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void read(file);
        }} />
      </label>
      {status && <p role="status">{status}</p>}
      {text && children(text)}
    </>
  );
}
