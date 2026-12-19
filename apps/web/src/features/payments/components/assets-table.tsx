import { BrandLogo } from "@/components/brand-logo";
import { formatAmount, formatUsd } from "@/lib/format";

import type { AssetRow } from "../services/balance-service";
import { findChain, findRoute, findToken } from "../services/catalog";
import table from "./data-table.module.css";
import { TokenAvatar } from "./token-avatar";

type AssetsTableProps = {
  rows: AssetRow[];
};

export function AssetsTable({ rows }: AssetsTableProps) {
  return (
    <div className={table.scroll}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>Network</th>
            <th>Asset</th>
            <th>Public</th>
            <th>Shielded</th>
            <th>Routes</th>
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
                  <span className={table.stack}>
                    {formatAmount(row.publicAmount)} {token.symbol}
                    <span className={table.pill}>
                      {formatUsd(row.publicAmount * token.priceUsd)}
                    </span>
                  </span>
                </td>
                <td>
                  <span className={table.stack}>
                    {formatAmount(row.shieldedAmount)} {token.symbol}
                    <span className={table.pill}>
                      {formatUsd(row.shieldedAmount * token.priceUsd)}
                    </span>
                  </span>
                </td>
                <td>
                  {row.routeIds.length > 0 ? (
                    <span className={table.logos}>
                      {row.routeIds.map((routeId) => (
                        <BrandLogo
                          key={routeId}
                          name={findRoute(routeId).logo}
                          size={22}
                          className={table.logo}
                        />
                      ))}
                    </span>
                  ) : (
                    <span className={table.muted}>None</span>
                  )}
                </td>
                <td className={table.end}>{formatUsd(row.valueUsd)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && <p className={table.empty}>No assets match this filter</p>}
    </div>
  );
}
