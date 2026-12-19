import { BrandLogo } from "@/components/brand-logo";
import { formatAmount, formatUsd } from "@/lib/format";

import { findChain, findToken } from "../services/catalog";
import type { ChainId, TokenSymbol } from "../types";
import table from "./data-table.module.css";
import { TokenAvatar } from "./token-avatar";

export type AssetRow = {
  chainId: ChainId;
  token: TokenSymbol;
  amount: number;
  valueUsd: number;
};

type AssetsTableProps = {
  rows: AssetRow[];
  loading: boolean;
};

export function AssetsTable({ rows, loading }: AssetsTableProps) {
  return (
    <div className={table.scroll}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>Network</th>
            <th>Asset</th>
            <th>Balance</th>
            <th className={table.end}>Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const token = findToken(row.token);
            const chain = findChain(row.chainId);
            return (
              <tr key={`${row.chainId}-${row.token}`}>
                <td>
                  <BrandLogo name={chain.logo} size={20} className={table.logo} />
                </td>
                <td>
                  <span className={table.asset}>
                    <TokenAvatar token={token} chain={chain} size={32} />
                    <span>
                      <strong>{token.symbol}</strong>
                      <small>{token.name}</small>
                    </span>
                  </span>
                </td>
                <td>
                  {formatAmount(row.amount)} {token.symbol}
                </td>
                <td className={table.end}>{formatUsd(row.valueUsd)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className={table.empty}>{loading ? "Reading balances" : "No assets on this network"}</p>
      )}
    </div>
  );
}
