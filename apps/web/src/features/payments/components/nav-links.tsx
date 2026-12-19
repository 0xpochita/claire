"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "./nav-links.module.css";

const NAV_ITEMS = [
  { label: "Send", href: "/app" },
  { label: "Swap", href: "/app/swap" },
  { label: "Yield", href: "/app/yield" },
  { label: "Profile", href: "/app/profile" },
];

export function NavLinks() {
  const pathname = usePathname();

  return (
    <nav className={styles.nav} aria-label="App">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={styles.link}
            aria-current={active ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
