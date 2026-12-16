import Link from "next/link";

import { ArrowRightIcon } from "./arrow-right-icon";
import { ChainStrip } from "./chain-strip";
import styles from "./hero.module.css";
import { HeroPanel } from "./hero-panel";
import { TicketIcon } from "./ticket-icon";

export function Hero() {
  return (
    <div className={styles.shell}>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.frame} aria-hidden="true" />
        <HeroPanel side="left" />
        <HeroPanel side="right" />
        <div className={styles.content}>
          <Link href="#apply" className={styles.badge}>
            <TicketIcon className={styles.badgeIcon} />
            <span>Invitational beta</span>
            <ArrowRightIcon className={styles.icon} />
          </Link>
          <h1 id="hero-title" className={styles.title}>
            Autonomous
            <br />
            cross-chain agents
          </h1>
          <p className={styles.description}>
            AI agents that quote, swap and settle across every chain through NEAR Intents, inside
            the limits you sign.
          </p>
          <div className={styles.actions}>
            <Link href="#demo" className={`${styles.action} ${styles.primary}`}>
              Book demo
              <ArrowRightIcon className={styles.icon} />
            </Link>
            <Link href="#apply" className={`${styles.action} ${styles.secondary}`}>
              Apply now
            </Link>
          </div>
        </div>
      </section>
      <ChainStrip />
    </div>
  );
}
