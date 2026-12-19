import Link from "next/link";

import { LogoMark } from "@/components/logo-mark";

import { DOCS_GITHUB_URL, getSearchEntries } from "../services/navigation";
import styles from "./docs-header.module.css";
import { DocsSearch } from "./docs-search";

export function DocsHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <Link href="/" className={styles.home} aria-label="Claire home">
          <LogoMark className={styles.logo} />
          <span>claire</span>
        </Link>
        <Link href="/docs" className={styles.section}>
          Docs
        </Link>
      </div>
      <DocsSearch entries={getSearchEntries()} />
      <div className={styles.actions}>
        <Link href={DOCS_GITHUB_URL} className={styles.link}>
          GitHub
        </Link>
        <Link href="/app" className={styles.cta}>
          Launch app
        </Link>
      </div>
    </header>
  );
}
