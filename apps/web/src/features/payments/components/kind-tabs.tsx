import type { ComponentType, SVGProps } from "react";

import type { SendKind } from "../types";
import { SendIcon } from "./icons/send-icon";
import { ShieldOutlineIcon } from "./icons/shield-outline-icon";
import { UnshieldIcon } from "./icons/unshield-icon";
import styles from "./kind-tabs.module.css";

const KINDS: { id: SendKind; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: "send", label: "Send", Icon: SendIcon },
  { id: "shield", label: "Shield", Icon: ShieldOutlineIcon },
  { id: "unshield", label: "Unshield", Icon: UnshieldIcon },
];

type KindTabsProps = {
  value: SendKind;
  onChange: (kind: SendKind) => void;
};

export function KindTabs({ value, onChange }: KindTabsProps) {
  return (
    <div className={styles.tabs} role="tablist" aria-label="Payment type">
      {KINDS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === value}
          className={styles.tab}
          onClick={() => onChange(id)}
        >
          <Icon className={styles.icon} />
          {label}
        </button>
      ))}
    </div>
  );
}
