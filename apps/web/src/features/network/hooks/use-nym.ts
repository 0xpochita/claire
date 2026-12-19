"use client";

import { useSyncExternalStore } from "react";

import { getNymSnapshot, subscribeNym } from "../services/nym-tunnel";

export function useNym() {
  return useSyncExternalStore(subscribeNym, getNymSnapshot, getNymSnapshot);
}
