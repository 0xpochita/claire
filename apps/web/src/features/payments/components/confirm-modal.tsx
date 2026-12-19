"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { useNetwork, useSimulation } from "@/features/network";
import { useWallet } from "@/features/wallet";
import { formatAmount, formatEta, formatUsd } from "@/lib/format";

import { getRouter } from "../services/private-router";
import { addReceipt } from "../services/receipt-store";
import type { ReadyQuote, Receipt, ReceiptDraft } from "../types";
import styles from "./confirm-modal.module.css";
import { Modal } from "./modal";

type ConfirmModalProps = {
  draft: ReceiptDraft | null;
  quote: ReadyQuote | undefined;
  onCancel: () => void;
  onComplete: (receipt: Receipt) => void;
};

const TITLES = {
  send: "Confirm send",
  swap: "Confirm swap",
  shield: "Confirm shield",
  unshield: "Confirm unshield",
  yield: "Confirm yield",
};

export function ConfirmModal({ draft, quote, onCancel, onComplete }: ConfirmModalProps) {
  const [shown, setShown] = useState(draft);
  const [steps, setSteps] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string>();
  const controller = useRef<AbortController | null>(null);
  const network = useNetwork();
  const simulation = useSimulation();
  const { account } = useWallet();

  if (draft && draft !== shown) {
    setShown(draft);
    setSteps([]);
    setRunning(false);
    setError(undefined);
  }

  useEffect(() => () => controller.current?.abort(), []);

  const mode = simulation.active ? "simulate" : "live";

  const run = async (confirmed: ReceiptDraft) => {
    if (!quote || !account) {
      throw new Error("Connect a wallet and pick a route first");
    }
    controller.current = new AbortController();
    const labels: string[] = [];
    const privacy = await getRouter(network.name, simulation.active).send(quote.live, {
      account,
      signal: controller.current.signal,
      onStep: (step) => {
        labels.push(step.label);
        setSteps([...labels]);
      },
    });
    const receipt: Receipt = {
      ...confirmed,
      route: {
        ...confirmed.route,
        hides: privacy.hides,
        leaks: privacy.leaks,
        trust: privacy.trust,
      },
      txHash: privacy.txHash,
      createdAt: privacy.createdAt,
      simulated: privacy.simulated,
      checks: privacy.checks,
    };
    addReceipt(network.name, account, receipt);
    onComplete(receipt);
  };

  const confirm = () => {
    if (!shown || running) {
      return;
    }
    setError(undefined);
    setSteps([]);
    setRunning(true);
    run(shown)
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : "Transaction failed");
      })
      .finally(() => setRunning(false));
  };

  const cancel = () => {
    if (!running) {
      onCancel();
    }
  };

  return (
    <Modal open={draft !== null} title={shown ? TITLES[shown.kind] : ""} onClose={cancel}>
      {shown && (
        <div className={styles.body}>
          {mode === "simulate" && (
            <p className={styles.simulation}>
              Simulation on mainnet. Real quotes and chain state. Nothing is signed or sent
            </p>
          )}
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
          {error && <p className={styles.error}>{error}</p>}
          <AnimatePresence mode="wait" initial={false}>
            {running ? (
              <motion.ol
                key="steps"
                className={styles.steps}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                {steps.map((label, index) => (
                  <li
                    key={`${index}-${label}`}
                    className={index < steps.length - 1 ? styles.done : styles.active}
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
                  {error ? "Try again" : mode === "simulate" ? "Run simulation" : "Confirm"}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </Modal>
  );
}
