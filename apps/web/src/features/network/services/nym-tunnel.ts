type TunnelStatus = "off" | "connecting" | "ready" | "failed";

export type NymSnapshot = {
  enabled: boolean;
  status: TunnelStatus;
  routed: number;
  direct: number;
};

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const MIXNET_TIMEOUT_MS = 15_000;

const listeners = new Set<() => void>();
let snapshot: NymSnapshot = { enabled: true, status: "off", routed: 0, direct: 0 };
let tunnel: Promise<Fetcher> | undefined;

function update(patch: Partial<NymSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

export function subscribeNym(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNymSnapshot() {
  return snapshot;
}

export function setNymEnabled(enabled: boolean) {
  update({ enabled });
}

export function ensureTunnel() {
  tunnel ??= import("@nymproject/mix-fetch")
    .then(async (module) => {
      update({ status: "connecting" });
      await module.setupMixTunnel();
      update({ status: "ready" });
      return module.mixFetch as Fetcher;
    })
    .catch((error: unknown) => {
      tunnel = undefined;
      update({ status: "failed" });
      throw error;
    });
  return tunnel;
}

function resolveUrl(input: RequestInfo | URL) {
  const raw = input instanceof Request ? input.url : input.toString();
  return new URL(raw, window.location.origin);
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Mixnet request timed out")), milliseconds);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error("Mixnet request failed"));
      },
    );
  });
}

export async function routedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = resolveUrl(input);
  if (snapshot.enabled && snapshot.status !== "ready") {
    void ensureTunnel().catch(() => undefined);
  }
  if (snapshot.enabled && snapshot.status === "ready" && url.protocol === "https:") {
    try {
      const mixFetch = await ensureTunnel();
      const headers = new Headers(init?.headers);
      if (!headers.has("Accept")) {
        headers.set("Accept", "application/json");
      }
      const response = await withTimeout(
        mixFetch(url.toString(), { ...init, headers }),
        MIXNET_TIMEOUT_MS,
      );
      update({ routed: snapshot.routed + 1 });
      return response;
    } catch {
      update({ direct: snapshot.direct + 1 });
      return fetch(url, init);
    }
  }
  update({ direct: snapshot.direct + 1 });
  return fetch(url, init);
}
