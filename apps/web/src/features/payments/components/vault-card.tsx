import { formatAmount, formatUsd } from "@/lib/format";

import { findChain, findToken } from "../services/catalog";
import { netApy } from "../services/yield-service";
import type { YieldVault } from "../types";
import { TokenAvatar } from "./token-avatar";
import styles from "./vault-card.module.css";

type VaultCardProps = {
  vault: YieldVault;
  position: number;
  selected: boolean;
  onSelect: () => void;
};

export function VaultCard({ vault, position, selected, onSelect }: VaultCardProps) {
  const token = findToken(vault.asset);
  const chain = findChain(vault.chainId);

  return (
    <button
      type="button"
      className={`${styles.card} ${selected ? styles.selected : ""}`}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <div className={styles.head}>
        <TokenAvatar token={token} chain={chain} size={36} />
        <span className={styles.name}>
          <strong>{vault.symbol}</strong>
          <small>
            {chain.name} · {vault.underlying}
          </small>
        </span>
        <span className={styles.apy}>
          <strong>{netApy(vault).toFixed(2)}%</strong>
          <small>Net APY</small>
        </span>
      </div>
      <div className={styles.foot}>
        <span>TVL {formatUsd(vault.tvlUsd)}</span>
        <span>
          {position > 0 ? `Your position ${formatAmount(position)} ${token.symbol}` : "No position"}
        </span>
      </div>
    </button>
  );
}
