import Link from "next/link";

import { ArrowRightIcon } from "./arrow-right-icon";
import { LogoMark } from "./logo-mark";
import { NotchCorner } from "./notch-corner";
import styles from "./site-header.module.css";

const NAV_ITEMS = [
  { label: "Product", href: "#product" },
  { label: "Pricing", href: "#pricing" },
  { label: "Documentation", href: "#documentation" },
  { label: "Blog", href: "#blog" },
];

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand} aria-label="Claire home">
        <LogoMark className={styles.logo} />
        <span>Claire</span>
      </Link>
      <div className={styles.notch}>
        <NotchCorner className={styles.corner} />
        <nav className={styles.nav} aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <Link key={item.href} href={item.href} className={styles.navLink}>
              {item.label}
            </Link>
          ))}
        </nav>
        <NotchCorner className={`${styles.corner} ${styles.cornerEnd}`} />
      </div>
      <Link href="#sign-in" className={styles.cta}>
        <span className={styles.ctaIcon}>
          <ArrowRightIcon />
        </span>
        Sign in
      </Link>
    </header>
  );
}
