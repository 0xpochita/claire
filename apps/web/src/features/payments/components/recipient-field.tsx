import type { PaymentKind, RecipientKind } from "../types";
import styles from "./recipient-field.module.css";

const RECIPIENT_KINDS: { id: RecipientKind; label: string; placeholder: string }[] = [
  { id: "address", label: "Address", placeholder: "0x… or name.eth" },
  { id: "link", label: "Claim link", placeholder: "" },
];

type RecipientFieldProps = {
  kind: PaymentKind;
  recipientKind: RecipientKind;
  recipient: string;
  receiveLabel: string;
  onRecipientKindChange: (kind: RecipientKind) => void;
  onRecipientChange: (value: string) => void;
};

export function RecipientField({
  kind,
  recipientKind,
  recipient,
  receiveLabel,
  onRecipientKindChange,
  onRecipientChange,
}: RecipientFieldProps) {
  const active = RECIPIENT_KINDS.find((item) => item.id === recipientKind);

  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <span className={styles.label}>To</span>
        <span className={styles.receive}>{receiveLabel}</span>
      </div>
      {kind === "shield" ? (
        <p className={styles.note}>Your shielded balance on the selected route</p>
      ) : (
        <>
          {kind === "send" && (
            <div className={styles.kinds} role="radiogroup" aria-label="Recipient type">
              {RECIPIENT_KINDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={item.id === recipientKind}
                  className={styles.kind}
                  onClick={() => onRecipientKindChange(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          {kind === "send" && recipientKind === "link" ? (
            <p className={styles.note}>A one time claim link is created after sending</p>
          ) : (
            <input
              className={styles.input}
              placeholder={kind === "unshield" ? "Public address 0x…" : active?.placeholder}
              aria-label="Recipient"
              value={recipient}
              onChange={(event) => onRecipientChange(event.target.value)}
            />
          )}
        </>
      )}
    </div>
  );
}
