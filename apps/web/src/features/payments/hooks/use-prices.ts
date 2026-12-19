"use client";

import { useSyncExternalStore } from "react";

import { getPrices, getServerPrices, subscribePrices } from "../services/price-store";

export function usePrices() {
  return useSyncExternalStore(subscribePrices, getPrices, getServerPrices);
}
