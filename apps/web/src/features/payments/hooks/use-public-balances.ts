"use client";

import { useEffect, useState } from "react";

import { useNetwork } from "@/features/network";
import { useWallet } from "@/features/wallet";

import { type PublicBalance, readPublicBalances } from "../services/public-balances";

type BalancesState = {
  key: string;
  balances: PublicBalance[];
};

export function usePublicBalances() {
  const network = useNetwork();
  const { account } = useWallet();
  const [state, setState] = useState<BalancesState>({ key: "", balances: [] });
  const key = account ? `${network.name}|${account}` : "";

  useEffect(() => {
    if (!account) {
      return;
    }
    let active = true;
    const requestKey = `${network.name}|${account}`;
    readPublicBalances(network, account)
      .then((balances) => {
        if (active) {
          setState({ key: requestKey, balances });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [network, account]);

  return {
    balances: state.key === key ? state.balances : [],
    loading: key !== "" && state.key !== key,
  };
}
