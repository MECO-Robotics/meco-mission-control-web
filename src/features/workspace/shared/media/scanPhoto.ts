import url from "./photo.worker?worker&url";

const trusted = (globalThis as typeof globalThis & {
  trustedTypes?: { createPolicy(name: string, rules: { createScriptURL(): string }): { createScriptURL(input: string): string } };
}).trustedTypes?.createPolicy("meco-photo-worker", { createScriptURL: () => url });

export async function scanPhoto(file: File, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  const worker = new Worker(trusted?.createScriptURL(url) ?? url, { type: "module" });
  const stop = AbortSignal.any([signal, AbortSignal.timeout(45000)]);
  try {
    return await new Promise<string>((resolve, reject) => {
      stop.addEventListener("abort", () => reject(stop.reason), { once: true });
      worker.onerror = reject;
      worker.onmessage = ({ data }) => data ? resolve(data) : reject(new Error("Unreadable photo."));
      worker.postMessage(file);
    });
  } finally {
    worker.terminate();
  }
}
