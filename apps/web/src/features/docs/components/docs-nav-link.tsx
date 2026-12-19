"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "./docs-nav-link.module.css";

type DocsNavLinkProps = {
  href: string;
  label: string;
};

export function DocsNavLink({ href, label }: DocsNavLinkProps) {
  const active = usePathname() === href;

  return (
    <Link
      href={href}
      className={active ? `${styles.link} ${styles.active}` : styles.link}
      aria-current={active ? "page" : undefined}
    >
      {label}
    </Link>
  );
}
