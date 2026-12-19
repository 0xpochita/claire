"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { formatAmount, shortenHex } from "@/lib/format";

import type { Receipt } from "../types";
import { Modal } from "./modal";
import styles from "./receipt-modal.module.css";

type ReceiptModalProps = {
  receipt: Receipt | null;
  onClose: () => void;
};

const KIND_LABELS = {
  send: "Sent",
  swap: "Swapped",
  shield: "Shielded",
  unshield: "Unshielded",
  yield: "Yield",
};

const LIST = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.045, delayChildren: 0.12 } },
};

const ITEM = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: "easeOut" } },
} as const;

export function ReceiptModal({ receipt, onClose }: ReceiptModalProps) {
  const [shown, setShown] = useState(receipt);
  const reduceMotion = useReducedMotion();
  if (receipt && receipt !== shown) {
    setShown(receipt);
  }

  const lines = shown
    ? [
        {
          label: "Route",
          value: (
            <>
              <BrandLogo name={shown.route.logo} size={14} className={styles.logo} />
              {shown.route.name} on {shown.chain.name}
            </>
          ),
        },
        { label: "Hidden", value: shown.route.hides.join(" · "), capitalize: true },
        { label: "Public", value: shown.route.leaks.join(" · ") },
        {
          label: "Network",
          value: shown.viaMixnet ? (
            <>
              <BrandLogo name="Nym" size={14} className={styles.logo} />
              Nym mixnet
            </>
          ) : (
            "Clearnet"
          ),
        },
        {
          label: "Trust",
          value: shown.route.trust.length > 0 ? shown.route.trust.join(" · ") : "None",
        },
        { label: "Tx hash", value: shortenHex(shown.txHash, 10, 6) },
      ]
    : [];

  return (
    <Modal open={receipt !== null} title="Privacy receipt" onClose={onClose}>
      {shown && (
        <motion.div
          className={styles.body}
          variants={LIST}
          initial={reduceMotion ? "visible" : "hidden"}
          animate="visible"
        >
          <motion.div className={styles.summary} variants={ITEM}>
            <motion.span
              className={styles.status}
              initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 22, delay: 0.1 }}
            >
              {shown.action ?? KIND_LABELS[shown.kind]}
            </motion.span>
            <strong>
              {formatAmount(shown.amount)} {shown.token.symbol}
              {shown.output && (
                <>
                  {" → "}
                  {formatAmount(shown.output.amount)} {shown.output.token.symbol}
                </>
              )}
            </strong>
            <span className={styles.to}>to {shown.recipient}</span>
          </motion.div>
          <dl className={styles.lines}>
            {lines.map((line) => (
              <motion.div key={line.label} variants={ITEM}>
                <dt>{line.label}</dt>
                <dd className={line.capitalize ? styles.capitalize : undefined}>{line.value}</dd>
              </motion.div>
            ))}
          </dl>
          <motion.p className={styles.tip} variants={ITEM}>
            Wait before unshielding the same amount because matching amounts can link you
          </motion.p>
          <motion.button type="button" className={styles.done} variants={ITEM} onClick={onClose}>
            Done
          </motion.button>
        </motion.div>
      )}
    </Modal>
  );
}
