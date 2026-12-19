"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { useNetwork } from "@/features/network";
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
  const network = useNetwork();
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
        {
          label: "Tx hash",
          value: shown.simulated ? "Not sent in simulation" : shortenHex(shown.txHash, 10, 6),
        },
      ]
    : [];

  const explorer =
    shown && !shown.simulated
      ? network.chains[shown.chain.id]?.chain.blockExplorers?.default.url
      : undefined;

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
              {shown.simulated ? "Simulated" : (shown.action ?? KIND_LABELS[shown.kind])}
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
          {shown.checks && shown.checks.length > 0 && (
            <motion.ul className={styles.checks} variants={ITEM}>
              {shown.checks.map((check) => (
                <li key={check}>{check}</li>
              ))}
            </motion.ul>
          )}
          {explorer && (
            <motion.a
              className={styles.explorer}
              variants={ITEM}
              href={`${explorer}/tx/${shown.txHash}`}
              target="_blank"
              rel="noreferrer"
            >
              View on explorer
            </motion.a>
          )}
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
