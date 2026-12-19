"use client";

import { useSyncExternalStore } from "react";

import {
  getServerWalletSnapshot,
  getWalletSnapshot,
  subscribeWallet,
} from "../services/injected-wallet";

export function useWallet() {
  return useSyncExternalStore(subscribeWallet, getWalletSnapshot, getServerWalletSnapshot);
}
