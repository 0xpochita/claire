import { splitAmount } from "@/lib/format";

import styles from "./amount-text.module.css";

type AmountTextProps = {
  value: number;
  decimals?: number;
  unit?: string;
};

export function AmountText({ value, decimals = 6, unit }: AmountTextProps) {
  const { integer, fraction } = splitAmount(value, decimals);
  return (
    <span className={styles.amount}>
      <strong>{integer}</strong>
      {fraction && <span className={styles.fraction}>.{fraction}</span>}
      {unit && <span className={styles.unit}>{unit}</span>}
    </span>
  );
}
