import { formatAmount } from "@/lib/format";

import { findChain, findToken } from "../services/catalog";
import type { LiveVault } from "../services/yield-reader";
import { TokenAvatar } from "./token-avatar";
import styles from "./vault-card.module.css";

type VaultCardProps = {
  vault: LiveVault;
  selected: boolean;
  onSelect: () => void;
};

export function VaultCard({ vault, selected, onSelect }: VaultCardProps) {
  const token = findToken(vault.config.asset);
  const chain = findChain(vault.config.chainId);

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
          <strong>{vault.config.symbol}</strong>
          <small>
            {chain.name} · {vault.config.source}
          </small>
        </span>
        <span className={styles.apy}>
          <strong>{vault.netApy.toFixed(2)}%</strong>
          <small>Net APY</small>
        </span>
      </div>
      <div className={styles.foot}>
        <span>
          TVL {formatAmount(vault.tvl, 2)} {token.symbol}
        </span>
        <span>Gross {vault.apy.toFixed(2)}%</span>
      </div>
    </button>
  );
}
