import type { PaymentKind } from "../types";
import styles from "./recipient-field.module.css";

type RecipientFieldProps = {
  kind: PaymentKind;
  recipient: string;
  receiveLabel: string;
  onRecipientChange: (value: string) => void;
};

export function RecipientField({
  kind,
  recipient,
  receiveLabel,
  onRecipientChange,
}: RecipientFieldProps) {
  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <span className={styles.label}>To</span>
        <span className={styles.receive}>{receiveLabel}</span>
      </div>
      {kind === "shield" ? (
        <p className={styles.note}>Your shielded balance on the selected route</p>
      ) : (
        <input
          className={styles.input}
          placeholder={kind === "unshield" ? "Public address 0x…" : "0x… or a route address"}
          aria-label="Recipient"
          value={recipient}
          onChange={(event) => onRecipientChange(event.target.value)}
        />
      )}
    </div>
  );
}
