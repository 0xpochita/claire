import Link from "next/link";

import { BrandLogo, type BrandName } from "@/components/brand-logo";

import styles from "./site-footer.module.css";

const PRODUCT_LINKS = [
  { label: "Routes", href: "#routes" },
  { label: "How it works", href: "#how-it-works" },
  { label: "API & SDK", href: "/docs/quickstart" },
  { label: "Docs", href: "/docs" },
  { label: "FAQ", href: "#faq" },
];

const ROUTE_LINKS: { label: string; href: string; logo: BrandName }[] = [
  { label: "Privacy Pools", href: "https://docs.privacypools.com", logo: "Privacy Pools" },
  { label: "AnomaPay", href: "https://anoma.net", logo: "AnomaPay" },
  { label: "Zama", href: "https://docs.zama.ai", logo: "Zama" },
  { label: "Hinkal", href: "https://hinkal.io", logo: "Hinkal" },
  { label: "Nym", href: "https://nym.com/docs", logo: "Nym" },
  { label: "NEAR Intents", href: "https://docs.near-intents.org", logo: "NEAR Intents" },
];

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.top}>
        <div className={styles.cta}>
          <h2 className={styles.title} data-split>
            Launch Claire
          </h2>
          <p className={styles.text}>Send stablecoins privately on any chain</p>
          <Link href="/app" className={styles.button}>
            Launch app
          </Link>
        </div>
        <nav className={styles.columns} aria-label="Footer">
          <div className={styles.column}>
            <h3>Product</h3>
            <ul>
              {PRODUCT_LINKS.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className={styles.link}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.column}>
            <h3>Routes</h3>
            <ul>
              {ROUTE_LINKS.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className={styles.link}>
                    <BrandLogo name={link.logo} size={16} className={styles.logo} />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
      <div className={styles.meta}>
        <p>Claire ©2026</p>
        <p>Early software that has not been audited</p>
      </div>
      <p className={styles.wordmark} aria-hidden="true" data-fade>
        claire
      </p>
    </footer>
  );
}
