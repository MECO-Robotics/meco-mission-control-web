export function newLocalId() {
  return `local-${Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16).padStart(8, "0")).join("")}`;
}

export function localCommandError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}
