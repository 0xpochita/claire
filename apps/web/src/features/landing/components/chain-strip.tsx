import styles from "./chain-strip.module.css";
import { NotchCorner } from "./notch-corner";

const CHAINS = [
  "NEAR",
  "Ethereum",
  "Bitcoin",
  "Solana",
  "Base",
  "Arbitrum",
  "BNB Chain",
  "TON",
  "Tron",
];

export function ChainStrip() {
  return (
    <div className={styles.strip}>
      <p className={styles.label}>Settles across every major chain</p>
      <div className={styles.notch}>
        <NotchCorner className={styles.corner} />
        <ul className={styles.list}>
          {CHAINS.map((chain) => (
            <li key={chain}>{chain}</li>
          ))}
        </ul>
        <NotchCorner className={`${styles.corner} ${styles.cornerEnd}`} />
      </div>
    </div>
  );
}
