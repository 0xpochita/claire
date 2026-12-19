import type { NetworkName } from "@/config/networks";

import type { Receipt } from "../types";

const listeners = new Set<() => void>();
const EMPTY: Receipt[] = [];
const cache = new Map<string, Receipt[]>();

function storageKey(network: NetworkName, account: string) {
  return `claire:receipts:${network}:${account.toLowerCase()}`;
}

function read(key: string): Receipt[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Receipt[]) : [];
  } catch {
    return [];
  }
}

function write(key: string, receipts: Receipt[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(receipts));
    return true;
  } catch {
    return false;
  }
}

export function subscribeReceipts(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getReceipts(network: NetworkName, account: string | undefined) {
  if (!account) {
    return EMPTY;
  }
  const key = storageKey(network, account);
  const existing = cache.get(key);
  if (existing) {
    return existing;
  }
  const loaded = read(key);
  cache.set(key, loaded);
  return loaded;
}

export function getServerReceipts() {
  return EMPTY;
}

export function addReceipt(network: NetworkName, account: string, receipt: Receipt) {
  const key = storageKey(network, account);
  const next = [receipt, ...getReceipts(network, account)].slice(0, 200);
  cache.set(key, next);
  write(key, next);
  listeners.forEach((listener) => listener());
}
