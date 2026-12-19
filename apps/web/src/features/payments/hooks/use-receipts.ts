"use client";

import { useSyncExternalStore } from "react";

import { useNetwork } from "@/features/network";
import { useWallet } from "@/features/wallet";

import { getReceipts, getServerReceipts, subscribeReceipts } from "../services/receipt-store";

export function useReceipts() {
  const network = useNetwork();
  const { account } = useWallet();
  return useSyncExternalStore(
    subscribeReceipts,
    () => getReceipts(network.name, account),
    getServerReceipts,
  );
}
