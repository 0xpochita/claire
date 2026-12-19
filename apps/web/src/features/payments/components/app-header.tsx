import Link from "next/link";

import { LogoMark } from "@/components/logo-mark";
import { shortenHex } from "@/lib/format";

import { WALLET_ADDRESS } from "../services/catalog";
import styles from "./app-header.module.css";
import { GearIcon } from "./icons/gear-icon";
import { NavLinks } from "./nav-links";

export function AppHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.left}>
        <Link href="/" className={styles.brand} aria-label="Claire home">
          <LogoMark className={styles.logo} />
          <span>claire</span>
        </Link>
        <NavLinks />
      </div>
      <div className={styles.right}>
        <button type="button" className={styles.iconButton} aria-label="Settings">
          <GearIcon />
        </button>
        <span className={styles.walletMark} aria-hidden="true">
          <LogoMark />
        </span>
        <span className={styles.wallet}>{shortenHex(WALLET_ADDRESS)}</span>
      </div>
    </header>
  );
}
