import type { Entry, Session, Resource } from "./model";
export const hosted =
  document.querySelector("meta[name=ember-api]")?.getAttribute("content") ===
  "sites";
export const gateway =
  document.querySelector("meta[name=ember-api]")?.getAttribute("content") ===
  "gateway";
export type Config = {
  cloud: boolean;
  ai: boolean;
  deletion: boolean;
  admin: boolean;
  resources: Resource;
};
export const defaults: Config = {
  cloud: false,
  ai: false,
  deletion: false,
  admin: false,
  resources: {},
};
export async function request(
  path: string,
  data?: unknown,
  method = data === undefined ? "GET" : "POST",
  signal?: AbortSignal,
) {
  if (!gateway && !hosted) throw new Error("Cloud services are unavailable.");
  const r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Ember": "1" },
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: "no-store",
    credentials: "same-origin",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(16000)])
      : AbortSignal.timeout(16000),
  });
  if (!r.ok)
    throw new Error(
      r.status === 401
        ? "Your session expired. Sign in again."
        : r.status === 429
          ? "Please wait a minute and try again."
          : "Request unsuccessful. Check your details or try again.",
    );
  return r;
}
export async function api<T>(
  path: string,
  data?: unknown,
  method?: string,
  signal?: AbortSignal,
) {
  return (await (await request(path, data, method, signal)).json()) as T;
}
export async function account() {
  return await api<Session>("account");
}
export async function saveCloud(
  e: Entry,
  signal: AbortSignal,
  committed: (e: Entry) => void,
  safety: () => void,
) {
  const r = await request("checkin", e, "POST", signal);
  if (!r.body) throw Error("Empty response");
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "",
    saved = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop()!;
    for (const frame of frames) {
      const data = frame
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5))
        .join("\n");
      if (!data) continue;
      const msg = JSON.parse(data);
      if (msg.event === "safety" && msg.urgent) {
        safety();
        return;
      }
      if (msg.event === "saved") {
        committed(msg.entry);
        saved = true;
      }
      if (msg.event === "done" && saved) return;
    }
  }
  if (!saved) throw Error("No saved confirmation");
}
