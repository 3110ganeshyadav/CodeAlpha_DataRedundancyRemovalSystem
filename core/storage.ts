import { Problem, mutate, empty, type Mutation, type Snapshot } from "./engine";

export type Store = {
  mode: "cloud" | "offline";
  read: () => Promise<Snapshot>;
  update: (op: Mutation) => Promise<Snapshot>;
};
async function request(op?: Mutation): Promise<Snapshot> {
  const r = await fetch("/api/workspace", {
    method: op ? "POST" : "GET",
    cache: "no-store",
    headers: op
      ? { "Content-Type": "application/json", "X-ClearSift": "1" }
      : {},
    body: op ? JSON.stringify(op) : undefined,
  });
  if (!r.headers.get("content-type")?.includes("application/json"))
    throw new Problem("Sign in and reload to reconnect to your database.", 401);
  const data = (await r.json()) as Snapshot & { error?: string };
  if (!r.ok)
    throw new Problem(
      data.error || "Connection failed. Try refreshing.",
      r.status,
    );
  return data;
}
export const cloud: Store = {
  mode: "cloud",
  read: () => request(),
  update: (op) => request(op),
};

// IDB serializes read/modify/write transactions even when multiple tabs are open.
export function offline(): Store {
  function useLocal(op?: Mutation): Promise<Snapshot> {
    return new Promise((resolve, reject) => {
      const error = () =>
        reject(
          new Problem(
            "Local storage could not open. Allow browser storage and reopen this file in Chrome or Edge.",
          ),
        );
      const open = indexedDB.open("clearsift-workspace-v1", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("data");
      open.onerror = error;
      open.onsuccess = () => {
        const database = open.result;
        const tx = database.transaction("data", op ? "readwrite" : "readonly");
        const table = tx.objectStore("data"),
          read = table.get("snapshot");
        let result: Snapshot;
        read.onsuccess = () => {
          try {
            result = read.result ?? empty();
            if (op) {
              result = mutate(result, op).next;
              table.put(result, "snapshot");
            }
          } catch (err) {
            reject(err);
            tx.abort();
          }
        };
        tx.oncomplete = () => {
          database.close();
          resolve(result);
        };
        tx.onabort = () => {
          database.close();
          error();
        };
      };
    });
  }
  return {
    mode: "offline",
    read: () => useLocal(),
    update: (op) => useLocal(op),
  };
}
