import { formatAmount, formatUsd } from "@/lib/format";

import type { Chain, Token } from "../types";
import { ChevronDownIcon } from "./icons/chevron-down-icon";
import { TokenAvatar } from "./token-avatar";
import styles from "./token-field.module.css";

const PRESETS = [
  { label: "25%", ratio: 0.25 },
  { label: "50%", ratio: 0.5 },
  { label: "Max", ratio: 1 },
];

type TokenFieldProps = {
  label?: string;
  readOnly?: boolean;
  token: Token;
  chain: Chain;
  balance: number;
  price: number;
  amount: string;
  onAmountChange: (value: string) => void;
  onSelectToken?: () => void;
};

export function TokenField({
  label = "From",
  readOnly = false,
  token,
  chain,
  balance,
  price,
  amount,
  onAmountChange,
  onSelectToken,
}: TokenFieldProps) {
  const usd = (Number(amount) || 0) * price;

  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <span className={styles.label}>{label}</span>
        <span className={styles.balance}>Balance: {formatAmount(balance)}</span>
      </div>
      <div className={styles.row}>
        {onSelectToken ? (
          <button type="button" className={styles.token} onClick={onSelectToken}>
            <TokenAvatar token={token} chain={chain} />
            <span className={styles.tokenText}>
              <strong>{token.symbol}</strong>
              <small>{chain.name}</small>
            </span>
            <ChevronDownIcon className={styles.chevron} />
          </button>
        ) : (
          <span className={styles.token}>
            <TokenAvatar token={token} chain={chain} />
            <span className={styles.tokenText}>
              <strong>{token.symbol}</strong>
              <small>{chain.name}</small>
            </span>
          </span>
        )}
        <input
          className={styles.input}
          inputMode="decimal"
          placeholder="0"
          aria-label="Amount"
          value={amount}
          readOnly={readOnly}
          tabIndex={readOnly ? -1 : undefined}
          onChange={(event) => {
            const next = event.target.value.replace(",", ".");
            if (/^\d*\.?\d*$/.test(next)) {
              onAmountChange(next);
            }
          }}
        />
      </div>
      <div className={styles.row}>
        <span />
        <span className={styles.usd}>{usd > 0 ? formatUsd(usd) : "$-"}</span>
      </div>
      {!readOnly && (
        <div className={styles.presets}>
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={styles.preset}
              onClick={() => onAmountChange(String(Number((balance * preset.ratio).toFixed(6))))}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
