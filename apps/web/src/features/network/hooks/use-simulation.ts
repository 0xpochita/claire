"use client";

import { useSyncExternalStore } from "react";

import {
  getServerSimulation,
  getSimulation,
  subscribeSimulation,
} from "../services/simulation-store";
import { useNetwork } from "./use-network";

export function useSimulation() {
  const network = useNetwork();
  const enabled = useSyncExternalStore(subscribeSimulation, getSimulation, getServerSimulation);
  return { enabled, active: network.name === "mainnet" && enabled };
}
