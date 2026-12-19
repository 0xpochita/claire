import { switchChain as switchProviderChain } from "@claire/router";
import { type Address, type Chain, type EIP1193Provider, getAddress } from "viem";

export type WalletSnapshot = {
  available: boolean;
  account?: Address;
  chainId?: number;
};

const listeners = new Set<() => void>();
const SERVER_SNAPSHOT: WalletSnapshot = { available: false };
let snapshot: WalletSnapshot = SERVER_SNAPSHOT;
let bound = false;

export function getProvider() {
  if (typeof window === "undefined") {
    return undefined;
  }
  return (window as { ethereum?: EIP1193Provider }).ethereum;
}

function update(patch: Partial<WalletSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

function toAccount(accounts: unknown) {
  const first = Array.isArray(accounts) ? accounts[0] : undefined;
  return typeof first === "string" ? getAddress(first) : undefined;
}

function bind(provider: EIP1193Provider) {
  if (bound) {
    return;
  }
  bound = true;
  update({ available: true });
  provider.on("accountsChanged", (accounts) => update({ account: toAccount(accounts) }));
  provider.on("chainChanged", (chainId) => update({ chainId: Number(chainId) }));
  void provider.request({ method: "eth_accounts" }).then((accounts) => {
    update({ account: toAccount(accounts) });
  });
  void provider.request({ method: "eth_chainId" }).then((chainId) => {
    update({ chainId: Number(chainId) });
  });
}

export function subscribeWallet(listener: () => void) {
  const provider = getProvider();
  if (provider) {
    bind(provider);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getWalletSnapshot() {
  return snapshot;
}

export function getServerWalletSnapshot() {
  return SERVER_SNAPSHOT;
}

export async function connectWallet() {
  const provider = getProvider();
  if (!provider) {
    throw new Error("No browser wallet found");
  }
  bind(provider);
  const accounts = await provider.request({ method: "eth_requestAccounts" });
  update({ account: toAccount(accounts) });
}

export async function disconnectWallet() {
  const provider = getProvider();
  update({ account: undefined });
  await provider
    ?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] })
    .catch(() => undefined);
}

export async function switchChain(chain: Chain) {
  const provider = getProvider();
  if (!provider) {
    throw new Error("No browser wallet found");
  }
  await switchProviderChain(provider, chain);
}
