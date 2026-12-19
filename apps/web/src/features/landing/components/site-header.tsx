import Link from "next/link";

import { BrandLogo, type BrandName } from "@/components/brand-logo";
import { LogoMark } from "@/components/logo-mark";

import { ChevronIcon } from "./chevron-icon";
import styles from "./site-header.module.css";

type MenuLink = {
  label: string;
  href: string;
  description?: string;
  logo?: BrandName;
};

const GITHUB_URL = "https://github.com/0xpochita/claire";

const MENUS: { label: string; links: MenuLink[] }[] = [
  {
    label: "Product",
    links: [
      { label: "How it works", href: "#how-it-works", description: "Payment flows step by step" },
      { label: "Routes", href: "#routes", description: "Supported privacy protocols" },
      { label: "FAQ", href: "#faq", description: "Frequently asked questions" },
    ],
  },
  {
    label: "Routes",
    links: [
      { label: "Privacy Pools", href: "https://docs.privacypools.com", logo: "Privacy Pools" },
      { label: "AnomaPay", href: "https://anoma.net", logo: "AnomaPay" },
      { label: "Zama", href: "https://docs.zama.ai", logo: "Zama" },
      { label: "Hinkal", href: "https://hinkal.io", logo: "Hinkal" },
      { label: "Nym", href: "https://nym.com/docs", logo: "Nym" },
      { label: "NEAR Intents", href: "https://docs.near-intents.org", logo: "NEAR Intents" },
    ],
  },
  {
    label: "Developers",
    links: [
      { label: "Docs", href: "/docs", description: "Guides and SDK reference" },
      { label: "API & SDK", href: "/docs/quickstart", description: "Typed quotes from one router" },
      { label: "GitHub", href: GITHUB_URL, description: "Source code" },
    ],
  },
];

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link href="/" className={styles.brand} aria-label="Claire home">
          <LogoMark className={styles.logo} />
          <span>claire</span>
        </Link>
        <nav className={styles.nav} aria-label="Primary">
          {MENUS.map((menu) => (
            <div key={menu.label} className={styles.group}>
              <button type="button" className={styles.trigger} aria-haspopup="true">
                {menu.label}
                <ChevronIcon className={styles.chevron} />
              </button>
              <div className={styles.menu}>
                <ul>
                  {menu.links.map((link) => (
                    <li key={link.label}>
                      <Link href={link.href} className={styles.item}>
                        {link.logo && (
                          <BrandLogo name={link.logo} size={20} className={styles.itemLogo} />
                        )}
                        <span className={styles.itemText}>
                          <span>{link.label}</span>
                          {link.description && <small>{link.description}</small>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </nav>
        <div className={styles.actions}>
          <Link href="/docs" className={styles.link}>
            Docs
          </Link>
          <Link href={GITHUB_URL} className={styles.link}>
            GitHub
          </Link>
          <Link href="/app" className={styles.cta}>
            Launch app
          </Link>
        </div>
      </div>
    </header>
  );
}
