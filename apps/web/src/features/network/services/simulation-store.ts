const STORAGE_KEY = "claire:simulate-mainnet";
const listeners = new Set<() => void>();
let current: boolean | undefined;

function readStored() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

function persist(enabled: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    return true;
  } catch {
    return false;
  }
}

export function getSimulation() {
  current ??= readStored();
  return current;
}

export function getServerSimulation() {
  return true;
}

export function subscribeSimulation(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setSimulation(enabled: boolean) {
  current = enabled;
  persist(enabled);
  listeners.forEach((listener) => listener());
}
