import styles from "./wallet-avatar.module.css";

const HUES = [12, 28, 45, 95, 150, 175, 195, 210, 340];

function pick(address: string, start: number) {
  const value = Number.parseInt(address.slice(start, start + 4), 16) || 0;
  return HUES[value % HUES.length] ?? 0;
}

export function WalletAvatar({ address }: { address: string }) {
  const from = pick(address, 2);
  const to = pick(address, 10);
  const angle = (Number.parseInt(address.slice(-2), 16) || 0) % 360;

  return (
    <span
      className={styles.avatar}
      style={{
        background: `linear-gradient(${angle}deg, hsl(${from} 80% 62%), hsl(${to} 75% 45%))`,
      }}
      aria-hidden="true"
    />
  );
}
