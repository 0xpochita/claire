"use client";

import { useState } from "react";

import { PUBLIC_ENV } from "@/config/env";
import { getTokenConfig } from "@/config/networks";
import { setNymEnabled, useNetwork, useNym } from "@/features/network";
import { useWallet } from "@/features/wallet";
import { formatAmount } from "@/lib/format";

import { useCountdown } from "../hooks/use-countdown";
import { usePrices } from "../hooks/use-prices";
import { useRouteQuotes } from "../hooks/use-route-quotes";
import { useTokenBalance } from "../hooks/use-token-balance";
import { findChain, findToken } from "../services/catalog";
import type { ChainId, ReadyQuote, Receipt, ReceiptDraft, TokenSymbol } from "../types";
import { ConfirmModal } from "./confirm-modal";
import { GearIcon } from "./icons/gear-icon";
import { SwapIcon } from "./icons/swap-icon";
import { PaymentDetails } from "./payment-details";
import { PoweredBy } from "./powered-by";
import { QuotesPanel } from "./quotes-panel";
import { ReceiptModal } from "./receipt-modal";
import styles from "./send-screen.module.css";
import surface from "./surface.module.css";
import { TokenField } from "./token-field";
import { TokenModal } from "./token-modal";

const QUOTE_TTL_SECONDS = 60;

type Side = "from" | "to";

export function SwapScreen() {
  const [chainId, setChainId] = useState<ChainId>("bnb");
  const [fromSymbol, setFromSymbol] = useState<TokenSymbol>("USDT");
  const [toSymbol, setToSymbol] = useState<TokenSymbol>("BNB");
  const [amount, setAmount] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const [picking, setPicking] = useState<Side | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);

  const network = useNetwork();
  const { account } = useWallet();
  const prices = usePrices();
  const viaMixnet = useNym().enabled;
  const chain = findChain(chainId);
  const from = findToken(fromSymbol);
  const to = findToken(toSymbol);
  const balance = useTokenBalance(chainId, fromSymbol);
  const toBalance = useTokenBalance(chainId, toSymbol);
  const numericAmount = Number(amount) || 0;
  const fromPrice = prices[fromSymbol] ?? 0;
  const toPrice = prices[toSymbol] ?? 0;
  const distinct = fromSymbol !== toSymbol;
  const overLimit =
    network.name === "mainnet" && numericAmount * fromPrice > PUBLIC_ENV.NEXT_PUBLIC_MAX_USD_PER_TX;

  const { quotes, loading } = useRouteQuotes({
    kind: "swap",
    chainId,
    token: fromSymbol,
    outputToken: toSymbol,
    amount: distinct ? amount : "",
  });
  const readyQuotes = quotes.filter((quote): quote is ReadyQuote => quote.status === "ready");
  const activeQuote = readyQuotes.find((quote) => quote.route.id === selectedId) ?? readyQuotes[0];
  const countdown = useCountdown(QUOTE_TTL_SECONDS, quotes.length > 0);

  const blocker = !account
    ? "Connect a wallet"
    : !getTokenConfig(network.name, chainId, fromSymbol) ||
        !getTokenConfig(network.name, chainId, toSymbol)
      ? "Token not on this network"
      : !distinct
        ? "Select two different tokens"
        : numericAmount <= 0
          ? "Enter an amount"
          : overLimit
            ? "Above the per payment limit"
            : loading
              ? "Finding routes"
              : !activeQuote
                ? "No route available"
                : null;

  const rate =
    fromPrice > 0 && toPrice > 0
      ? `1 ${from.symbol} ≈ ${formatAmount(fromPrice / toPrice, 6)} ${to.symbol}`
      : undefined;

  const flip = () => {
    setFromSymbol(toSymbol);
    setToSymbol(fromSymbol);
    setAmount(activeQuote ? String(Number(activeQuote.receive.toFixed(6))) : "");
    setSelectedId(undefined);
  };

  const submit = () => {
    if (blocker || !activeQuote) {
      return;
    }
    setDraft({
      kind: "swap",
      route: activeQuote.route,
      chain,
      token: from,
      amount: numericAmount,
      output: { token: to, amount: activeQuote.receive },
      recipient: "your wallet",
      viaMixnet,
    });
  };

  return (
    <div className={styles.screen}>
      <section className={styles.widget} aria-label="Private swap">
        <div className={styles.widgetHead}>
          <h2 className={surface.title}>Private swap</h2>
          <button type="button" className={styles.iconButton} aria-label="Swap settings">
            <GearIcon />
          </button>
        </div>
        <div className={styles.fields}>
          <TokenField
            token={from}
            chain={chain}
            balance={balance}
            price={fromPrice}
            amount={amount}
            onAmountChange={setAmount}
            onSelectToken={() => setPicking("from")}
          />
          <button type="button" className={styles.arrow} aria-label="Flip tokens" onClick={flip}>
            <SwapIcon />
          </button>
          <TokenField
            label="To"
            readOnly
            token={to}
            chain={chain}
            balance={toBalance}
            price={toPrice}
            amount={activeQuote ? String(Number(activeQuote.receive.toFixed(6))) : ""}
            onAmountChange={() => undefined}
            onSelectToken={() => setPicking("to")}
          />
        </div>
        <PaymentDetails
          quote={activeQuote}
          rate={rate}
          viaMixnet={viaMixnet}
          onMixnetChange={setNymEnabled}
        />
        <button
          type="button"
          className={styles.submit}
          disabled={blocker !== null}
          onClick={submit}
        >
          {blocker ?? "Swap privately"}
        </button>
        <PoweredBy />
      </section>
      <QuotesPanel
        quotes={quotes}
        unit={to.symbol}
        selectedId={activeQuote?.route.id}
        countdown={countdown}
        onSelect={setSelectedId}
      />
      <TokenModal
        open={picking !== null}
        chainId={chainId}
        onClose={() => setPicking(null)}
        onSelect={(nextChain, nextToken) => {
          setChainId(nextChain);
          if (picking === "to") {
            setToSymbol(nextToken);
          } else {
            setFromSymbol(nextToken);
          }
          setSelectedId(undefined);
          setPicking(null);
        }}
      />
      <ConfirmModal
        draft={draft}
        quote={activeQuote}
        onCancel={() => setDraft(null)}
        onComplete={(completed) => {
          setDraft(null);
          setReceipt(completed);
        }}
      />
      <ReceiptModal
        receipt={receipt}
        onClose={() => {
          setReceipt(null);
          setAmount("");
        }}
      />
    </div>
  );
}
