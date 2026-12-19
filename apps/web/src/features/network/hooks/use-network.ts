"use client";

import { useSyncExternalStore } from "react";

import { NETWORKS } from "@/config/networks";

import { getNetworkName, getServerNetworkName, subscribeNetwork } from "../services/network-store";

export function useNetwork() {
  const name = useSyncExternalStore(subscribeNetwork, getNetworkName, getServerNetworkName);
  return NETWORKS[name];
}
