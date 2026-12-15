import styles from "./chain-strip.module.css";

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
      <ul className={styles.list}>
        {CHAINS.map((chain) => (
          <li key={chain}>{chain}</li>
        ))}
      </ul>
    </div>
  );
}
