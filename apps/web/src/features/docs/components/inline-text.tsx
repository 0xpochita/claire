import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./inline-text.module.css";

const TOKEN = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g;
const LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;

type InlineTextProps = {
  text: string;
};

function renderToken(token: string, key: number): ReactNode {
  if (token.startsWith("`")) {
    return (
      <code key={key} className={styles.code}>
        {token.slice(1, -1)}
      </code>
    );
  }
  if (token.startsWith("**")) {
    return <strong key={key}>{token.slice(2, -2)}</strong>;
  }
  const link = LINK.exec(token);
  if (!link) {
    return token;
  }
  const [, label = "", href = ""] = link;
  const content = label.startsWith("`") ? renderToken(label, 0) : label;
  if (href.startsWith("/") && !href.endsWith(".txt")) {
    return (
      <Link key={key} href={href} className={styles.link}>
        {content}
      </Link>
    );
  }
  return (
    <a key={key} href={href} className={styles.link}>
      {content}
    </a>
  );
}

export function InlineText({ text }: InlineTextProps) {
  return (
    <>{text.split(TOKEN).map((part, index) => (index % 2 ? renderToken(part, index) : part))}</>
  );
}
