"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import type { Quote } from "../types";
import { InfoIcon } from "./icons/info-icon";
import { RefreshIcon } from "./icons/refresh-icon";
import { ShieldIcon } from "./icons/shield-icon";
import { QuoteCard } from "./quote-card";
import styles from "./quotes-panel.module.css";

type QuotesPanelProps = {
  quotes: Quote[];
  unit: string;
  selectedId: string | undefined;
  countdown: number;
  onSelect: (routeId: string) => void;
};

export function QuotesPanel({ quotes, unit, selectedId, countdown, onSelect }: QuotesPanelProps) {
  const ready = quotes.filter((quote) => quote.status === "ready").length;
  const failed = quotes.length - ready;
  const reduceMotion = useReducedMotion();

  return (
    <section className={styles.panel} aria-label="Private quotes">
      <header className={styles.header}>
        <div className={styles.title}>
          <span className={styles.pill}>
            Private quotes
            <ShieldIcon className={styles.pillIcon} />
          </span>
          <span className={styles.info} title="Quotes are simulated before sending">
            <InfoIcon />
          </span>
        </div>
        <div className={styles.counters}>
          {quotes.length > 0 && (
            <>
              <span className={styles.counter}>
                <strong>{ready}</strong>/{quotes.length}
              </span>
              {failed > 0 && <span className={styles.failed}>Unavailable {failed}</span>}
            </>
          )}
          <span className={styles.refresh}>
            <RefreshIcon />
            {countdown}s
          </span>
        </div>
      </header>
      <AnimatePresence mode="wait" initial={false}>
        {quotes.length === 0 ? (
          <motion.div
            key="empty"
            className={styles.empty}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <strong>Enter an amount to find routes</strong>
            <p>Private quotes appear here once the payment has enough details</p>
          </motion.div>
        ) : (
          <motion.div key="list" className={styles.list} exit={{ opacity: 0 }}>
            <AnimatePresence initial>
              {quotes.map((quote, index) => (
                <motion.div
                  key={quote.route.id}
                  layout={!reduceMotion}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 32,
                    delay: reduceMotion ? 0 : index * 0.06,
                  }}
                >
                  <QuoteCard
                    quote={quote}
                    unit={unit}
                    selected={quote.route.id === selectedId}
                    onSelect={() => onSelect(quote.route.id)}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
