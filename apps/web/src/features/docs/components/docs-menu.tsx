"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useState } from "react";

import styles from "./docs-menu.module.css";

type DocsMenuProps = {
  children: ReactNode;
};

export function DocsMenu({ children }: DocsMenuProps) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;

  return (
    <div className={styles.menu} data-open={open}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls="docs-navigation"
        onClick={() => setOpenPath(open ? null : pathname)}
      >
        <span>Menu</span>
        <svg viewBox="0 0 12 12" aria-hidden="true" className={styles.chevron}>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      <div id="docs-navigation" className={styles.panel}>
        {children}
      </div>
    </div>
  );
}
