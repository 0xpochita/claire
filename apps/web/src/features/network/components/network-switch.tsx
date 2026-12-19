"use client";

import { NETWORK_NAMES, NETWORKS } from "@/config/networks";
import { switchChain, useWallet } from "@/features/wallet";

import { useNetwork } from "../hooks/use-network";
import { setNetworkName } from "../services/network-store";
import styles from "./network-switch.module.css";

const LABELS = { testnet: "Testnet", mainnet: "Mainnet" } as const;

export function NetworkSwitch() {
  const network = useNetwork();
  const { account } = useWallet();

  return (
    <div className={styles.switch} role="radiogroup" aria-label="Network">
      {NETWORK_NAMES.map((name) => (
        <button
          key={name}
          type="button"
          role="radio"
          aria-checked={network.name === name}
          className={styles.option}
          data-network={name}
          onClick={() => {
            setNetworkName(name);
            const home = NETWORKS[name].chains.bnb?.chain;
            if (account && home) {
              switchChain(home).catch(() => undefined);
            }
          }}
        >
          <span className={styles.dot} aria-hidden="true" />
          {LABELS[name]}
        </button>
      ))}
    </div>
  );
}
