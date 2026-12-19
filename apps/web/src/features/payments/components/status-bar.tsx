"use client";

import { useEffect } from "react";

import { ensureTunnel, useNetwork, useNym } from "@/features/network";

import styles from "./status-bar.module.css";

const MIXNET_LABELS = {
  off: "Starting",
  connecting: "Connecting",
  ready: "Online",
  failed: "Offline · direct",
};

export function StatusBar() {
  const network = useNetwork();
  const nym = useNym();

  useEffect(() => {
    if (nym.enabled) {
      ensureTunnel().catch(() => undefined);
    }
  }, [nym.enabled]);

  const stats = [
    { label: "Network", value: network.name === "mainnet" ? "Mainnet" : "Testnet" },
    { label: "Mixnet", value: nym.enabled ? MIXNET_LABELS[nym.status] : "Disabled" },
    { label: "Routed calls", value: String(nym.routed) },
    { label: "Direct calls", value: String(nym.direct) },
  ];

  return (
    <footer className={styles.bar}>
      <div className={styles.stats}>
        <span className={styles.block}>
          <span className={styles.dot} />
          {network.name === "mainnet" ? "BNB Chain" : "BNB Testnet"}
        </span>
        {stats.map((stat) => (
          <span key={stat.label} className={styles.stat}>
            {stat.label}: {stat.value}
          </span>
        ))}
      </div>
      <span className={styles.version}>Ver. 0.2.0</span>
    </footer>
  );
}
