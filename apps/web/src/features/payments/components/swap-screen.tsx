"use client";

import { useMemo, useState } from "react";

import { formatAmount } from "@/lib/format";

import { useCountdown } from "../hooks/use-countdown";
import { findChain, findToken, getBalance } from "../services/catalog";
import { createTxHash, getSwapQuotes } from "../services/quote-service";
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
  const [viaMixnet, setViaMixnet] = useState(true);
  const [picking, setPicking] = useState<Side | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);

  const chain = findChain(chainId);
  const from = findToken(fromSymbol);
  const to = findToken(toSymbol);
  const balance = getBalance(chainId, fromSymbol);
  const numericAmount = Number(amount) || 0;

  const quotes = useMemo(
    () =>
      numericAmount > 0 && fromSymbol !== toSymbol
        ? getSwapQuotes({ chainId, from: fromSymbol, to: toSymbol, amount: numericAmount })
        : [],
    [chainId, fromSymbol, toSymbol, numericAmount],
  );
  const readyQuotes = quotes.filter((quote): quote is ReadyQuote => quote.status === "ready");
  const activeQuote = readyQuotes.find((quote) => quote.route.id === selectedId) ?? readyQuotes[0];
  const countdown = useCountdown(QUOTE_TTL_SECONDS, quotes.length > 0);

  const blocker =
    fromSymbol === toSymbol
      ? "Select two different tokens"
      : numericAmount <= 0
        ? "Enter an amount"
        : numericAmount > balance
          ? "Insufficient balance"
          : !activeQuote
            ? "No route available"
            : null;

  const rate = `1 ${from.symbol} ≈ ${formatAmount(from.priceUsd / to.priceUsd, 6)} ${to.symbol}`;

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
      recipient: "your shielded balance",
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
            balance={getBalance(chainId, toSymbol)}
            amount={activeQuote ? String(Number(activeQuote.receive.toFixed(6))) : ""}
            onAmountChange={() => undefined}
            onSelectToken={() => setPicking("to")}
          />
        </div>
        <PaymentDetails
          quote={activeQuote}
          rate={rate}
          viaMixnet={viaMixnet}
          onMixnetChange={setViaMixnet}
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
        onConfirm={(confirmed) => {
          setDraft(null);
          setReceipt({
            ...confirmed,
            txHash: createTxHash(),
            createdAt: new Date().toISOString(),
          });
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
