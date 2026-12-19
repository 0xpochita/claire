"use client";

import { useEffect, useState } from "react";

import { useNetwork } from "@/features/network";

import { type LiveVault, readVaults } from "../services/yield-reader";

type VaultState = {
  network: string;
  vaults: LiveVault[];
};

export function useYieldVaults() {
  const network = useNetwork();
  const [state, setState] = useState<VaultState>({ network: "", vaults: [] });

  useEffect(() => {
    let active = true;
    readVaults(network)
      .then((vaults) => {
        if (active) {
          setState({ network: network.name, vaults });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [network]);

  const ready = state.network === network.name;
  return { vaults: ready ? state.vaults : [], loading: !ready };
}
