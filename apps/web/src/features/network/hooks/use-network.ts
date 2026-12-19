"use client";

import { NETWORKS } from "@claire/router";
import { useSyncExternalStore } from "react";

import { getNetworkName, getServerNetworkName, subscribeNetwork } from "../services/network-store";

export function useNetwork() {
  const name = useSyncExternalStore(subscribeNetwork, getNetworkName, getServerNetworkName);
  return NETWORKS[name];
}
