"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { formatAmount, formatEta, formatUsd } from "@/lib/format";

import type { ReadyQuote, ReceiptDraft } from "../types";
import styles from "./confirm-modal.module.css";
import { Modal } from "./modal";

type ConfirmModalProps = {
  draft: ReceiptDraft | null;
  quote: ReadyQuote | undefined;
  onCancel: () => void;
  onConfirm: (draft: ReceiptDraft) => void;
};

const TITLES = {
  send: "Confirm send",
  swap: "Confirm swap",
  shield: "Confirm shield",
  unshield: "Confirm unshield",
  yield: "Confirm yield",
};

const STEP_MS = 700;

function stepsFor(draft: ReceiptDraft) {
  const network = draft.viaMixnet ? "Broadcasting through Nym" : "Broadcasting";
  if (draft.kind === "swap") {
    return ["Locking the quote", `Swapping with ${draft.route.name}`, network];
  }
  if (draft.kind === "yield") {
    return ["Sizing the yield shares", "Generating the proof", network];
  }
  return ["Generating the proof", "Signing the transaction", network];
}

export function ConfirmModal({ draft, quote, onCancel, onConfirm }: ConfirmModalProps) {
  const [shown, setShown] = useState(draft);
  const [step, setStep] = useState(-1);
  const timers = useRef<number[]>([]);

  if (draft && draft !== shown) {
    setShown(draft);
    setStep(-1);
  }

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const processing = step >= 0;
  const steps = shown ? stepsFor(shown) : [];

  const confirm = () => {
    if (!shown || processing) {
      return;
    }
    setStep(0);
    timers.current = steps.map((_, index) =>
      window.setTimeout(
        () => {
          if (index === steps.length - 1) {
            onConfirm(shown);
            return;
          }
          setStep(index + 1);
        },
        STEP_MS * (index + 1),
      ),
    );
  };

  const cancel = () => {
    if (!processing) {
      onCancel();
    }
  };

  return (
    <Modal open={draft !== null} title={shown ? TITLES[shown.kind] : ""} onClose={cancel}>
      {shown && (
        <div className={styles.body}>
          <div className={styles.summary}>
            <span className={styles.caption}>{shown.action ?? `You ${shown.kind}`}</span>
            <strong>
              {formatAmount(shown.amount)} {shown.token.symbol}
            </strong>
            {shown.output ? (
              <span className={styles.to}>
                for about {formatAmount(shown.output.amount, 6)} {shown.output.token.symbol}
              </span>
            ) : (
              <span className={styles.to}>to {shown.recipient}</span>
            )}
          </div>
          <dl className={styles.lines}>
            <div>
              <dt>Route</dt>
              <dd>
                <BrandLogo name={shown.route.logo} size={14} className={styles.logo} />
                {shown.route.name} on {shown.chain.name}
              </dd>
            </div>
            {quote && !shown.output && (
              <div>
                <dt>Receives</dt>
                <dd>
                  {formatAmount(quote.receive, 6)} {shown.token.symbol}
                </dd>
              </div>
            )}
            <div>
              <dt>Hidden</dt>
              <dd className={styles.capitalize}>{shown.route.hides.join(" · ")}</dd>
            </div>
            <div>
              <dt>Public</dt>
              <dd>{shown.route.leaks.join(" · ")}</dd>
            </div>
            {quote && (
              <>
                <div>
                  <dt>Route fee</dt>
                  <dd>{formatUsd(quote.feeUsd)}</dd>
                </div>
                <div>
                  <dt>Est. time</dt>
                  <dd>{formatEta(quote.etaSeconds)}</dd>
                </div>
              </>
            )}
            <div>
              <dt>Network</dt>
              <dd>{shown.viaMixnet ? "Nym mixnet" : "Clearnet"}</dd>
            </div>
          </dl>
          <AnimatePresence mode="wait" initial={false}>
            {processing ? (
              <motion.ol
                key="steps"
                className={styles.steps}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                {steps.map((label, index) => (
                  <li
                    key={label}
                    className={
                      index < step ? styles.done : index === step ? styles.active : styles.waiting
                    }
                  >
                    <span className={styles.dot} />
                    {label}
                  </li>
                ))}
              </motion.ol>
            ) : (
              <motion.div
                key="actions"
                className={styles.actions}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <button type="button" className={styles.cancel} onClick={cancel}>
                  Cancel
                </button>
                <button type="button" className={styles.confirm} onClick={confirm}>
                  Confirm
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </Modal>
  );
}
