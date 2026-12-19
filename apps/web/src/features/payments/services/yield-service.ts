import type { YieldVault } from "../types";
import { findToken } from "./catalog";

export function netApy(vault: YieldVault) {
  return vault.apy * (1 - vault.feeBps / 10000);
}

export function estimateYearly(vault: YieldVault, amount: number) {
  return amount * (netApy(vault) / 100);
}

export function positionUsd(vault: YieldVault, amount: number) {
  return amount * findToken(vault.asset).priceUsd;
}
