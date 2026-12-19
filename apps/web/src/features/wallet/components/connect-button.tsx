"use client";

import { useEffect, useRef, useState } from "react";

import { useNetwork } from "@/features/network";
import { shortenHex } from "@/lib/format";

import { useWallet } from "../hooks/use-wallet";
import { connectWallet, disconnectWallet, switchChain } from "../services/injected-wallet";
import styles from "./connect-button.module.css";

function reasonOf(error: unknown) {
  return error instanceof Error ? error.message : "Wallet request failed";
}

export function ConnectButton() {
  const wallet = useWallet();
  const network = useNetwork();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();
  const root = useRef<HTMLDivElement>(null);

  const homeChain = network.chains.bnb?.chain;
  const wrongChain = homeChain !== undefined && wallet.chainId !== homeChain.id;

  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  if (!wallet.account) {
    return (
      <button
        type="button"
        className={styles.connect}
        title={error}
        disabled={!wallet.available}
        onClick={() => {
          setError(undefined);
          connectWallet().catch((reason: unknown) => setError(reasonOf(reason)));
        }}
      >
        {wallet.available ? "Connect wallet" : "No wallet found"}
      </button>
    );
  }

  const account = wallet.account;

  return (
    <div ref={root} className={styles.root}>
      <button
        type="button"
        className={styles.account}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={wrongChain ? styles.warn : styles.ok} aria-hidden="true" />
        {shortenHex(account)}
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          <p className={styles.status}>
            {wrongChain ? `Wallet is not on ${homeChain.name}` : `Connected to ${homeChain?.name}`}
          </p>
          {wrongChain && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                switchChain(homeChain).catch((reason: unknown) => setError(reasonOf(reason)));
              }}
            >
              Switch to {homeChain.name}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              navigator.clipboard
                .writeText(account)
                .then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                })
                .catch(() => setCopied(false));
            }}
          >
            {copied ? "Copied" : "Copy address"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void disconnectWallet();
            }}
          >
            Disconnect
          </button>
          {error && <p className={styles.error}>{error}</p>}
        </div>
      )}
    </div>
  );
}
