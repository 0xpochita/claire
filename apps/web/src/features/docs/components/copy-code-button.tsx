"use client";

import { useState } from "react";

import styles from "./copy-code-button.module.css";

type CopyCodeButtonProps = {
  value: string;
};

export function CopyCodeButton({ value }: CopyCodeButtonProps) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      className={styles.button}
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
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
