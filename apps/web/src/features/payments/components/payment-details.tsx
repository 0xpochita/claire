import { BrandLogo } from "@/components/brand-logo";
import { formatEta, formatUsd } from "@/lib/format";

import type { ReadyQuote } from "../types";
import styles from "./payment-details.module.css";

type PaymentDetailsProps = {
  quote: ReadyQuote | undefined;
  rate?: string;
  viaMixnet: boolean;
  onMixnetChange: (value: boolean) => void;
};

export function PaymentDetails({ quote, rate, viaMixnet, onMixnetChange }: PaymentDetailsProps) {
  return (
    <dl className={styles.details}>
      {rate !== undefined && (
        <div className={styles.row}>
          <dt>Rate</dt>
          <dd>{rate}</dd>
        </div>
      )}
      <div className={styles.row}>
        <dt>Route</dt>
        <dd>
          {quote ? (
            <>
              <BrandLogo name={quote.route.logo} size={14} className={styles.logo} />
              {quote.route.name}
              {quote.route.swap && rate !== undefined ? ` via ${quote.route.swap.venue}` : ""}
            </>
          ) : (
            "--"
          )}
        </dd>
      </div>
      <div className={styles.row}>
        <dt>Hides</dt>
        <dd className={styles.capitalize}>{quote ? quote.route.hides.join(" · ") : "--"}</dd>
      </div>
      <div className={styles.row}>
        <dt>Est. time</dt>
        <dd>{quote ? formatEta(quote.etaSeconds) : "--"}</dd>
      </div>
      <div className={styles.row}>
        <dt>Route fee</dt>
        <dd>{quote ? formatUsd(quote.feeUsd) : "--"}</dd>
      </div>
      <div className={styles.row}>
        <dt>Route via Nym</dt>
        <dd>
          <button
            type="button"
            role="switch"
            aria-checked={viaMixnet}
            aria-label="Route requests through the Nym mixnet"
            className={styles.switch}
            onClick={() => onMixnetChange(!viaMixnet)}
          >
            <span />
          </button>
        </dd>
      </div>
    </dl>
  );
}
