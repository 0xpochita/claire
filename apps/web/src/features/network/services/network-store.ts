import { NETWORK_NAMES, type NetworkName } from "@claire/router";

import { PUBLIC_ENV } from "@/config/env";

const DEFAULT_NETWORK = PUBLIC_ENV.NEXT_PUBLIC_NETWORK;

const STORAGE_KEY = "claire:network";
const listeners = new Set<() => void>();
let current: NetworkName | undefined;

function readStored(): NetworkName {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return NETWORK_NAMES.find((name) => name === stored) ?? DEFAULT_NETWORK;
  } catch {
    return DEFAULT_NETWORK;
  }
}

export function getNetworkName() {
  current ??= readStored();
  return current;
}

export function getServerNetworkName() {
  return DEFAULT_NETWORK;
}

export function subscribeNetwork(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function persist(next: NetworkName) {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
    return true;
  } catch {
    return false;
  }
}

export function setNetworkName(next: NetworkName) {
  current = next;
  persist(next);
  listeners.forEach((listener) => listener());
}
