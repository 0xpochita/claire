import Link from "next/link";

import { ArrowRightIcon } from "./arrow-right-icon";
import { BrandLogo, type BrandName } from "./brand-logo";
import styles from "./hero.module.css";
import { MoneyFlow } from "./money-flow";

const PRIVATE_ROUTES: BrandName[] = ["Privacy Pools", "AnomaPay", "Zama", "Hinkal", "NEAR Intents"];

export function Hero() {
  return (
    <section className={styles.shell} aria-labelledby="hero-title">
      <div className={styles.hero}>
        <MoneyFlow />
        <div className={styles.scrim} aria-hidden="true" />
        <div className={styles.content}>
          <Link
            href="#routes"
            className={styles.badge}
            aria-label={`Private routes: ${PRIVATE_ROUTES.join(", ")}`}
          >
            <span className={styles.badgeLabel}>Private routes</span>
            <span className={styles.badgeLogos} aria-hidden="true">
              {PRIVATE_ROUTES.map((route) => (
                <BrandLogo key={route} name={route} size={18} className={styles.routeLogo} />
              ))}
            </span>
            <ArrowRightIcon className={styles.badgeIcon} />
          </Link>
          <h1 id="hero-title" className={styles.title}>
            <span className={styles.line}>Send stablecoins privately</span>
            <span className={`${styles.line} ${styles.accentLine}`}>on any chain</span>
          </h1>
          <p className={styles.description}>
            Claire selects the most private route for every payment and discloses what remains
            visible
          </p>
          <div className={styles.actions}>
            <Link href="#early-access" className={styles.primary}>
              Request early access
            </Link>
            <Link href="#how-it-works" className={styles.secondary}>
              View the SDK
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
