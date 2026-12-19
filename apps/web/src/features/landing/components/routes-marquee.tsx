import { BrandLogo, type BrandName } from "@/components/brand-logo";

import styles from "./routes-marquee.module.css";
import { SectionTitle } from "./section-title";

const ROWS: { items: BrandName[]; reverse: boolean }[] = [
  { items: ["Privacy Pools", "AnomaPay", "Zama", "Hinkal", "Nym", "NEAR Intents"], reverse: false },
  { items: ["Ethereum", "BNB Chain", "Base", "Arc", "Ethereum", "BNB Chain"], reverse: true },
];

export function RoutesMarquee() {
  return (
    <section className={styles.section} aria-labelledby="marquee-title">
      <SectionTitle
        id="marquee-title"
        eyebrow="Integrations"
        title="Built on leading"
        accent="privacy protocols"
        align="center"
      />
      <div className={styles.rows}>
        {ROWS.map((row) => (
          <div key={row.items.join()} className={styles.viewport}>
            <ul className={`${styles.track} ${row.reverse ? styles.reverse : ""}`}>
              {[...row.items, ...row.items].map((name, index) => (
                <li key={`${name}-${index}`} aria-hidden={index >= row.items.length}>
                  <BrandLogo name={name} size={32} className={styles.logo} />
                  <span>{name}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
