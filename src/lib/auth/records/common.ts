import { requestApi } from "../core/request";

export function requestRecord<TResponse, TPayload>(
  path: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  payload?: TPayload,
  onUnauthorized?: () => void,
  localActorMemberId?: string | null,
) {
  return requestApi<TResponse>(
    path,
    method === "DELETE"
      ? { method }
      : {
          method,
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
    onUnauthorized,
    localActorMemberId,
  );
}

export async function requestItem<TItem, TPayload>(
  ...args: Parameters<typeof requestRecord<{ item: TItem }, TPayload>>
) {
  return (await requestRecord<{ item: TItem }, TPayload>(...args)).item;
}
