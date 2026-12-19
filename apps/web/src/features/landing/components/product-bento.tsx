import Link from "next/link";

import { BrandLogo, type BrandName } from "@/components/brand-logo";

import styles from "./product-bento.module.css";

const QUOTES: {
  route: BrandName;
  label: string;
  chain: string;
  hides: string;
  recommended: boolean;
}[] = [
  {
    route: "Privacy Pools",
    label: "Privacy Pools",
    chain: "Ethereum",
    hides: "Sender and receiver",
    recommended: false,
  },
  {
    route: "AnomaPay",
    label: "AnomaPay",
    chain: "Base",
    hides: "Sender · receiver · amount",
    recommended: false,
  },
  {
    route: "Zama",
    label: "Zama cUSDT",
    chain: "BNB Chain",
    hides: "Amount and balance",
    recommended: true,
  },
];

const COMPARED: BrandName[] = ["Privacy Pools", "AnomaPay", "Zama", "Hinkal"];
const CHAINS: BrandName[] = ["Ethereum", "BNB Chain", "Base", "Arc"];

export function ProductBento() {
  return (
    <section id="routes" className={styles.section} aria-labelledby="product-title">
      <div className={styles.head}>
        <h2 id="product-title" className={styles.title} data-split>
          Private payments
          <span className={styles.accent}> with full disclosure</span>
        </h2>
        <div className={styles.partners} data-fade>
          <p className={styles.mono}>Protocols compared</p>
          <div className={styles.partnerLogos}>
            {COMPARED.map((name) => (
              <span key={name} className={styles.partner}>
                <BrandLogo name={name} size={22} className={styles.round} />
                {name}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className={styles.panel} data-stagger>
        <article className={`${styles.card} ${styles.router}`}>
          <div className={styles.routerCopy}>
            <p className={styles.cardTitle}>Router</p>
            <p className={styles.text}>
              Claire requests a quote from every route and compares fees and privacy side by side
            </p>
            <Link href="#how-it-works" className={styles.button}>
              Learn more
            </Link>
          </div>
          <ul className={styles.quotes}>
            <li className={styles.request}>
              <span className={styles.mono}>router.quote()</span>
              <span>25 USDC → 0x2d4b…0e58</span>
            </li>
            {QUOTES.map((quote) => (
              <li key={quote.label} className={quote.recommended ? styles.best : undefined}>
                <BrandLogo name={quote.route} size={28} className={styles.round} />
                <span className={styles.quoteText}>
                  <strong>{quote.label}</strong>
                  <small>
                    {quote.chain} · {quote.hides}
                  </small>
                </span>
                {quote.recommended && <span className={styles.tag}>Best</span>}
              </li>
            ))}
          </ul>
        </article>
        <article className={`${styles.card} ${styles.receipt}`}>
          <div className={styles.paper} aria-hidden="true">
            <p className={styles.paperHead}>Privacy receipt</p>
            <p>
              <span>Hidden</span> sender · receiver · amount
            </p>
            <p>
              <span>Public</span> pool deposit
            </p>
            <p>
              <span>Network</span> Nym mixnet
            </p>
          </div>
          <p className={styles.mono}>A receipt for every payment</p>
          <p className={styles.textSmall}>
            Each receipt lists what was hidden and what remained public
          </p>
        </article>
        <article className={`${styles.card} ${styles.stat}`}>
          <p className={styles.mono}>Private routes</p>
          <p className={styles.number}>4</p>
          <div className={styles.logoRow}>
            {COMPARED.map((name) => (
              <BrandLogo key={name} name={name} size={30} className={styles.stack} />
            ))}
          </div>
          <p className={styles.textSmall}>Four protocols behind a single interface</p>
        </article>
        <article className={`${styles.card} ${styles.stat}`}>
          <p className={styles.mono}>Chains</p>
          <p className={styles.number}>4</p>
          <div className={styles.logoRow}>
            {CHAINS.map((name) => (
              <BrandLogo key={name} name={name} size={30} className={styles.stack} />
            ))}
          </div>
          <p className={styles.textSmall}>Supported across four networks</p>
        </article>
        <article className={`${styles.card} ${styles.stat}`}>
          <p className={styles.mono}>Mixnet hops</p>
          <p className={styles.number}>5</p>
          <div className={styles.hops} aria-hidden="true">
            {[1, 2, 3, 4, 5].map((hop) => (
              <span key={hop} />
            ))}
          </div>
          <p className={styles.textSmall}>All requests travel through the Nym mixnet</p>
        </article>
      </div>
    </section>
  );
}
