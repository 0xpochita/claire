import { BrandLogo } from "@/components/brand-logo";
import { formatEta, formatUsd } from "@/lib/format";

import type { Quote } from "../types";
import { AmountText } from "./amount-text";
import styles from "./quote-card.module.css";

type QuoteCardProps = {
  quote: Quote;
  unit: string;
  selected: boolean;
  onSelect: () => void;
};

export function QuoteCard({ quote, unit, selected, onSelect }: QuoteCardProps) {
  if (quote.status === "failed") {
    return (
      <div className={`${styles.card} ${styles.failed}`}>
        <AmountText value={0} decimals={0} unit={unit} />
        <span className={styles.usd}>{quote.reason}</span>
        <div className={styles.footer}>
          <span className={styles.error}>Unavailable</span>
          <span className={styles.route}>
            {quote.route.name}
            <BrandLogo name={quote.route.logo} size={18} className={styles.logo} />
          </span>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`${styles.card} ${selected ? styles.selected : ""}`}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <AmountText value={quote.receive} unit={unit} />
      <span className={styles.usd}>{formatUsd(quote.receiveUsd)}</span>
      <span className={styles.meta}>
        Hides {quote.route.hides.join(" · ")} · {formatEta(quote.etaSeconds)}
      </span>
      <div className={styles.footer}>
        {quote.best ? (
          <span className={styles.best}>Best</span>
        ) : (
          <span className={styles.delta}>
            {quote.deltaPercent > 0 ? "+" : ""}
            {quote.deltaPercent.toFixed(3)}%
          </span>
        )}
        <span className={styles.route}>
          {quote.route.name}
          <BrandLogo name={quote.route.logo} size={18} className={styles.logo} />
        </span>
      </div>
    </button>
  );
}
