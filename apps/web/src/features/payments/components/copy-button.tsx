"use client";

import { useState } from "react";

import styles from "./copy-button.module.css";
import { CheckIcon } from "./icons/check-icon";
import { CopyIcon } from "./icons/copy-icon";

type CopyButtonProps = {
  value: string;
  variant?: "text" | "icon";
};

export function CopyButton({ value, variant = "text" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const label = copied ? "Copied" : "Copy";

  return (
    <button
      type="button"
      className={variant === "icon" ? styles.icon : styles.button}
      aria-label={variant === "icon" ? label : undefined}
      title={variant === "icon" ? label : undefined}
      onClick={() => {
        navigator.clipboard
          .writeText(value)
          .then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          })
          .catch(() => setCopied(false));
      }}
    >
      {variant === "icon" ? copied ? <CheckIcon /> : <CopyIcon /> : label}
    </button>
  );
}
