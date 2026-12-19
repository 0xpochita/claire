import type { ChainId, TokenSymbol } from "../types";
import { BALANCES, CHAINS, findToken, SHIELDED_HOLDINGS } from "./catalog";

export type AssetRow = {
  chainId: ChainId;
  token: TokenSymbol;
  publicAmount: number;
  shieldedAmount: number;
  routeIds: string[];
  valueUsd: number;
};

export function getAssetRows(): AssetRow[] {
  const rows = new Map<string, AssetRow>();
  const rowFor = (chainId: ChainId, token: TokenSymbol) => {
    const key = `${chainId}:${token}`;
    const existing = rows.get(key);
    if (existing) {
      return existing;
    }
    const row: AssetRow = {
      chainId,
      token,
      publicAmount: 0,
      shieldedAmount: 0,
      routeIds: [],
      valueUsd: 0,
    };
    rows.set(key, row);
    return row;
  };

  CHAINS.forEach((chain) => {
    Object.entries(BALANCES[chain.id]).forEach(([token, amount]) => {
      rowFor(chain.id, token as TokenSymbol).publicAmount += amount ?? 0;
    });
  });

  SHIELDED_HOLDINGS.forEach((holding) => {
    const row = rowFor(holding.chainId, holding.token);
    row.shieldedAmount += holding.amount;
    if (!row.routeIds.includes(holding.routeId)) {
      row.routeIds.push(holding.routeId);
    }
  });

  return [...rows.values()]
    .map((row) => ({
      ...row,
      valueUsd: (row.publicAmount + row.shieldedAmount) * findToken(row.token).priceUsd,
    }))
    .sort((left, right) => right.valueUsd - left.valueUsd);
}

export function getTotals(rows: AssetRow[]) {
  return rows.reduce(
    (totals, row) => {
      const price = findToken(row.token).priceUsd;
      return {
        publicUsd: totals.publicUsd + row.publicAmount * price,
        shieldedUsd: totals.shieldedUsd + row.shieldedAmount * price,
      };
    },
    { publicUsd: 0, shieldedUsd: 0 },
  );
}
