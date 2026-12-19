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
import type { ChainId, ReadyQuote, Receipt, ReceiptDraft, SendKind, TokenSymbol } from "../types";
import { ConfirmModal } from "./confirm-modal";
import { ArrowDownIcon } from "./icons/arrow-down-icon";
import { GearIcon } from "./icons/gear-icon";
import { KindTabs } from "./kind-tabs";
import { PaymentDetails } from "./payment-details";
import { PoweredBy } from "./powered-by";
import { QuotesPanel } from "./quotes-panel";
import { ReceiptModal } from "./receipt-modal";
import { RecipientField } from "./recipient-field";
import styles from "./send-screen.module.css";
import { TokenField } from "./token-field";
import { TokenModal } from "./token-modal";

const QUOTE_TTL_SECONDS = 60;
const ACTION_LABELS: Record<SendKind, string> = {
  send: "Send",
  shield: "Shield",
  unshield: "Unshield",
};

export function SendScreen() {
  const [kind, setKind] = useState<SendKind>("send");
  const [chainId, setChainId] = useState<ChainId>("bnb");
  const [preferredToken, setTokenSymbol] = useState<TokenSymbol>("USDT");
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);

  const network = useNetwork();
  const { account } = useWallet();
  const prices = usePrices();
  const viaMixnet = useNym().enabled;
  const available = Object.keys(network.chains[chainId]?.tokens ?? {}) as TokenSymbol[];
  const tokenSymbol = available.includes(preferredToken)
    ? preferredToken
    : (available[0] ?? preferredToken);
  const chain = findChain(chainId);
  const token = findToken(tokenSymbol);
  const balance = useTokenBalance(chainId, tokenSymbol);
  const numericAmount = Number(amount) || 0;
  const price = prices[tokenSymbol] ?? 0;
  const overLimit =
    network.name === "mainnet" && numericAmount * price > PUBLIC_ENV.NEXT_PUBLIC_MAX_USD_PER_TX;

  const { quotes, loading } = useRouteQuotes({
    kind,
    chainId,
    token: tokenSymbol,
    amount,
    recipient: kind === "shield" ? "" : recipient,
  });
  const readyQuotes = quotes.filter((quote): quote is ReadyQuote => quote.status === "ready");
  const activeQuote = readyQuotes.find((quote) => quote.route.id === selectedId) ?? readyQuotes[0];
  const countdown = useCountdown(QUOTE_TTL_SECONDS, quotes.length > 0);

  const needsRecipient = kind !== "shield";
  const blocker = !account
    ? "Connect a wallet"
    : !getTokenConfig(network.name, chainId, tokenSymbol)
      ? "Token not on this network"
      : numericAmount <= 0
        ? "Enter an amount"
        : numericAmount > balance && kind === "shield"
          ? "Insufficient balance"
          : overLimit
            ? "Above the per payment limit"
            : needsRecipient && recipient.trim() === ""
              ? "Add a recipient"
              : loading
                ? "Finding routes"
                : !activeQuote
                  ? "No route available"
                  : null;

  const receiveLabel = activeQuote
    ? `${formatAmount(activeQuote.receive, 6)} ${token.symbol}`
    : `-- ${token.symbol}`;

  const submit = () => {
    if (blocker || !activeQuote) {
      return;
    }
    setDraft({
      kind,
      route: activeQuote.route,
      chain,
      token,
      amount: numericAmount,
      recipient: kind === "shield" ? "your shielded balance" : recipient.trim(),
      viaMixnet,
    });
  };

  return (
    <div className={styles.screen}>
      <section className={styles.widget} aria-label="Private payment">
        <div className={styles.widgetHead}>
          <KindTabs
            value={kind}
            onChange={(next) => {
              setKind(next);
              setSelectedId(undefined);
            }}
          />
          <button type="button" className={styles.iconButton} aria-label="Payment settings">
            <GearIcon />
          </button>
        </div>
        <div className={styles.fields}>
          <TokenField
            token={token}
            chain={chain}
            balance={balance}
            price={price}
            amount={amount}
            onAmountChange={setAmount}
            onSelectToken={() => setTokenModalOpen(true)}
          />
          <span className={styles.arrow} aria-hidden="true">
            <ArrowDownIcon />
          </span>
          <RecipientField
            kind={kind}
            recipient={recipient}
            receiveLabel={receiveLabel}
            onRecipientChange={setRecipient}
          />
        </div>
        <PaymentDetails quote={activeQuote} viaMixnet={viaMixnet} onMixnetChange={setNymEnabled} />
        <button
          type="button"
          className={styles.submit}
          disabled={blocker !== null}
          onClick={submit}
        >
          {blocker ?? ACTION_LABELS[kind]}
        </button>
        <PoweredBy />
      </section>
      <QuotesPanel
        quotes={quotes}
        unit={token.symbol}
        selectedId={activeQuote?.route.id}
        countdown={countdown}
        onSelect={setSelectedId}
      />
      <TokenModal
        open={tokenModalOpen}
        chainId={chainId}
        onClose={() => setTokenModalOpen(false)}
        onSelect={(nextChain, nextToken) => {
          setChainId(nextChain);
          setTokenSymbol(nextToken);
          setSelectedId(undefined);
          setTokenModalOpen(false);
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
          setRecipient("");
        }}
      />
    </div>
  );
}
