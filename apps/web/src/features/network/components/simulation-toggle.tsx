"use client";

import { useNetwork } from "../hooks/use-network";
import { useSimulation } from "../hooks/use-simulation";
import { setSimulation } from "../services/simulation-store";
import styles from "./simulation-toggle.module.css";

export function SimulationToggle() {
  const network = useNetwork();
  const { enabled } = useSimulation();

  if (network.name !== "mainnet") {
    return null;
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      className={styles.toggle}
      title={
        enabled ? "Mainnet runs as a simulation and sends nothing" : "Mainnet sends real funds"
      }
      onClick={() => setSimulation(!enabled)}
    >
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} />
      </span>
      {enabled ? "Simulation" : "Live funds"}
    </button>
  );
}
