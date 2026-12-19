"use client";

import { useEffect, useState } from "react";

import { useNetwork } from "@/features/network";
import { useWallet } from "@/features/wallet";

import { getLiveQuotes, type RouteRequest, toIntent } from "../services/router";
import type { Quote } from "../types";

const DEBOUNCE_MS = 350;

type LiveState = {
  key: string;
  quotes: Quote[];
};

export function useRouteQuotes(request: RouteRequest) {
  const network = useNetwork();
  const { account } = useWallet();
  const [live, setLive] = useState<LiveState>({ key: "", quotes: [] });
  const { kind, chainId, token, outputToken, amount, recipient } = request;

  const valid =
    account !== undefined &&
    toIntent({ kind, chainId, token, outputToken, amount, recipient, account }, network) !== null;
  const key = valid
    ? [network.name, account, kind, chainId, token, outputToken, amount, recipient].join("|")
    : "";

  useEffect(() => {
    const intent = account
      ? toIntent({ kind, chainId, token, outputToken, amount, recipient, account }, network)
      : null;
    if (!intent) {
      return;
    }
    const requestKey = [
      network.name,
      account,
      kind,
      chainId,
      token,
      outputToken,
      amount,
      recipient,
    ].join("|");
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getLiveQuotes(intent, network, controller.signal)
        .then((quotes) => {
          if (!controller.signal.aborted) {
            setLive({ key: requestKey, quotes });
          }
        })
        .catch(() => undefined);
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [network, account, kind, chainId, token, outputToken, amount, recipient]);

  if (!key) {
    return { quotes: [], loading: false };
  }
  return { quotes: live.key === key ? live.quotes : [], loading: live.key !== key };
}
