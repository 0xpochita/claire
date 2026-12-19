"use client";

import { useMemo, useState } from "react";

import { formatAmount } from "@/lib/format";

import { useCountdown } from "../hooks/use-countdown";
import { findChain, findToken, getBalance } from "../services/catalog";
import { createTxHash, getQuotes } from "../services/quote-service";
import type {
  ChainId,
  ReadyQuote,
  Receipt,
  ReceiptDraft,
  RecipientKind,
  SendKind,
  TokenSymbol,
} from "../types";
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
  const [tokenSymbol, setTokenSymbol] = useState<TokenSymbol>("USDT");
  const [amount, setAmount] = useState("");
  const [recipientKind, setRecipientKind] = useState<RecipientKind>("address");
  const [recipient, setRecipient] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const [viaMixnet, setViaMixnet] = useState(true);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);

  const chain = findChain(chainId);
  const token = findToken(tokenSymbol);
  const balance = getBalance(chainId, tokenSymbol);
  const numericAmount = Number(amount) || 0;

  const quotes = useMemo(
    () =>
      numericAmount > 0
        ? getQuotes({ kind, chainId, token: tokenSymbol, amount: numericAmount })
        : [],
    [kind, chainId, tokenSymbol, numericAmount],
  );

  const readyQuotes = quotes.filter((quote): quote is ReadyQuote => quote.status === "ready");
  const activeQuote = readyQuotes.find((quote) => quote.route.id === selectedId) ?? readyQuotes[0];

  const countdown = useCountdown(QUOTE_TTL_SECONDS, quotes.length > 0);

  const needsRecipient = kind === "unshield" || (kind === "send" && recipientKind !== "link");
  const blocker =
    numericAmount <= 0
      ? "Enter an amount"
      : numericAmount > balance
        ? "Insufficient balance"
        : !activeQuote
          ? "No route available"
          : needsRecipient && recipient.trim() === ""
            ? "Add a recipient"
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
      recipient:
        kind === "shield"
          ? "your shielded balance"
          : kind === "send" && recipientKind === "link"
            ? "a new claim link"
            : recipient.trim(),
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
            amount={amount}
            onAmountChange={setAmount}
            onSelectToken={() => setTokenModalOpen(true)}
          />
          <span className={styles.arrow} aria-hidden="true">
            <ArrowDownIcon />
          </span>
          <RecipientField
            kind={kind}
            recipientKind={recipientKind}
            recipient={recipient}
            receiveLabel={receiveLabel}
            onRecipientKindChange={setRecipientKind}
            onRecipientChange={setRecipient}
          />
        </div>
        <PaymentDetails quote={activeQuote} viaMixnet={viaMixnet} onMixnetChange={setViaMixnet} />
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
          setRecipient("");
        }}
      />
    </div>
  );
}
