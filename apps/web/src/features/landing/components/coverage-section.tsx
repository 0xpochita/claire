import { BrandLogo, type BrandName } from "@/components/brand-logo";

import styles from "./coverage-section.module.css";
import { RouteGlobe } from "./route-globe";
import { SectionTitle } from "./section-title";

const ROUTES: { name: BrandName; hides: string }[] = [
  { name: "Privacy Pools", hides: "Sender and receiver" },
  { name: "AnomaPay", hides: "Sender · receiver · amount" },
  { name: "Zama", hides: "Amount and balance" },
  { name: "Hinkal", hides: "Sender · receiver · amount" },
  { name: "NEAR Intents", hides: "Swap details" },
];

const CHAINS: BrandName[] = ["Ethereum", "BNB Chain", "Base", "Arc"];

export function CoverageSection() {
  return (
    <section className={styles.section} aria-labelledby="coverage-title">
      <SectionTitle
        id="coverage-title"
        eyebrow="Coverage"
        title="Many private routes"
        accent="one place to send"
        description="Claire unifies every privacy protocol in a single payment flow"
        align="center"
      />
      <div className={styles.feature} data-fade>
        <div className={styles.featureCopy}>
          <h3>Private payments across every chain</h3>
          <p>
            Claire selects a private route on the chain you already use so funds never pass through
            a public step
          </p>
          <div className={styles.chips}>
            <div className={styles.chip}>
              <span className={styles.chipLabel}>You send from</span>
              <span className={styles.chipValue}>
                <span className={styles.stack}>
                  {CHAINS.map((chain) => (
                    <BrandLogo key={chain} name={chain} size={22} className={styles.stackLogo} />
                  ))}
                </span>
                Any supported chain
              </span>
            </div>
            <div className={styles.chip}>
              <span className={styles.chipLabel}>Routed through</span>
              <span className={styles.chipValue}>
                <span className={styles.stack}>
                  {ROUTES.map((route) => (
                    <BrandLogo
                      key={route.name}
                      name={route.name}
                      size={22}
                      className={styles.stackLogo}
                    />
                  ))}
                </span>
                Private routes
              </span>
            </div>
          </div>
        </div>
        <div className={styles.globeWrap}>
          <RouteGlobe />
        </div>
      </div>
      <div className={styles.cards} data-stagger>
        <article className={styles.card}>
          <h3>What each route hides</h3>
          <ul className={styles.routes}>
            {ROUTES.map((route) => (
              <li key={route.name}>
                <span className={styles.routeName}>
                  <BrandLogo name={route.name} size={24} className={styles.routeLogo} />
                  {route.name}
                </span>
                <span className={styles.routeHides}>{route.hides}</span>
              </li>
            ))}
          </ul>
        </article>
        <article className={styles.card}>
          <h3>Network privacy</h3>
          <p>Every request travels through the Nym mixnet so providers only observe an exit node</p>
          <div className={styles.hops} aria-hidden="true">
            <BrandLogo name="Nym" size={32} className={styles.routeLogo} />
            {[1, 2, 3, 4, 5].map((hop) => (
              <span key={hop} className={styles.hop} />
            ))}
            <span className={styles.exit}>Exit</span>
          </div>
        </article>
      </div>
    </section>
  );
}
