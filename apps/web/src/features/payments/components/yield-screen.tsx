"use client";

import { useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { setNymEnabled, useNetwork, useNym } from "@/features/network";
import { useWallet } from "@/features/wallet";
import { formatAmount } from "@/lib/format";

import { usePrices } from "../hooks/use-prices";
import { useRouteQuotes } from "../hooks/use-route-quotes";
import { useTokenBalance } from "../hooks/use-token-balance";
import { useYieldVaults } from "../hooks/use-yield-vaults";
import { findChain, findRoute, findToken } from "../services/catalog";
import type { ReadyQuote, Receipt, ReceiptDraft } from "../types";
import { ConfirmModal } from "./confirm-modal";
import { ReceiptModal } from "./receipt-modal";
import styles from "./send-screen.module.css";
import surface from "./surface.module.css";
import { TokenAvatar } from "./token-avatar";
import { TokenField } from "./token-field";
import { VaultCard } from "./vault-card";
import yieldStyles from "./yield-screen.module.css";

const PRIVACY_POOLS = findRoute("privacy-pools");

export function YieldScreen() {
  const [vaultId, setVaultId] = useState("");
  const [amount, setAmount] = useState("");
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const network = useNetwork();
  const { account } = useWallet();
  const prices = usePrices();
  const viaMixnet = useNym().enabled;
  const { vaults, loading } = useYieldVaults();
  const vault = vaults.find((item) => item.config.id === vaultId) ?? vaults[0];
  const asset = vault?.config.asset ?? "USDT";
  const chainId = vault?.config.chainId ?? "bnb";
  const token = findToken(asset);
  const chain = findChain(chainId);
  const balance = useTokenBalance(chainId, asset);
  const numericAmount = Number(amount) || 0;

  const { quotes, loading: quoting } = useRouteQuotes({
    kind: "yield",
    chainId,
    token: asset,
    amount: vault ? amount : "",
  });
  const quote = quotes.find(
    (item): item is ReadyQuote => item.status === "ready" && item.route.id === "privacy-pools",
  );
  const failure = quotes.find(
    (item) => item.status === "failed" && item.route.id === "privacy-pools",
  );

  const blocker = !vault
    ? network.name === "mainnet"
      ? "Loading vaults"
      : "Yield runs on mainnet"
    : !account
      ? "Connect a wallet"
      : numericAmount <= 0
        ? "Enter an amount"
        : numericAmount > balance
          ? "Insufficient balance"
          : quoting
            ? "Checking the vault"
            : !quote
              ? failure?.status === "failed"
                ? failure.reason
                : "Vault unavailable"
              : null;

  const yearly = vault ? (numericAmount * vault.netApy) / 100 : 0;

  const submit = () => {
    if (blocker || !vault) {
      return;
    }
    setDraft({
      kind: "yield",
      action: "Deposit to yield",
      route: PRIVACY_POOLS,
      chain,
      token,
      amount: numericAmount,
      recipient: `your private ${vault.config.symbol} position`,
      viaMixnet,
    });
  };

  return (
    <div className={styles.screen}>
      <section className={styles.widget} aria-label="Private yield">
        <div className={styles.widgetHead}>
          <h2 className={surface.title}>Private yield</h2>
        </div>
        <TokenField
          label="Deposit"
          token={token}
          chain={chain}
          balance={balance}
          price={prices[asset] ?? 0}
          amount={amount}
          onAmountChange={setAmount}
        />
        {vault && (
          <dl className={yieldStyles.details}>
            <div>
              <dt>Vault</dt>
              <dd className={yieldStyles.withLogo}>
                <TokenAvatar token={token} chain={chain} size={20} />
                {vault.config.symbol} on {chain.name}
              </dd>
            </div>
            <div>
              <dt>Earns from</dt>
              <dd className={yieldStyles.withLogo}>
                <BrandLogo name="Aave" size={18} className={yieldStyles.logo} />
                {vault.config.source}
              </dd>
            </div>
            <div>
              <dt>Net APY</dt>
              <dd>{vault.netApy.toFixed(2)}%</dd>
            </div>
            <div>
              <dt>Yearly estimate</dt>
              <dd className={yieldStyles.withLogo}>
                <BrandLogo name={token.logo} size={18} className={yieldStyles.logo} />
                {formatAmount(yearly, 4)} {token.symbol}
              </dd>
            </div>
            <div>
              <dt>Performance fee</dt>
              <dd>{vault.config.feeBps / 100}% of yield</dd>
            </div>
            <div>
              <dt>Hides</dt>
              <dd className={`${yieldStyles.withLogo} ${yieldStyles.capitalize}`}>
                <BrandLogo name={PRIVACY_POOLS.logo} size={18} className={yieldStyles.logo} />
                {PRIVACY_POOLS.hides.join(" · ")}
              </dd>
            </div>
            <div>
              <dt className={yieldStyles.withLogo}>
                <BrandLogo name="Nym" size={18} className={yieldStyles.logo} />
                Route via Nym
              </dt>
              <dd>
                <button
                  type="button"
                  role="switch"
                  aria-checked={viaMixnet}
                  aria-label="Route requests through the Nym mixnet"
                  className={yieldStyles.switch}
                  onClick={() => setNymEnabled(!viaMixnet)}
                >
                  <span />
                </button>
              </dd>
            </div>
          </dl>
        )}
        <button
          type="button"
          className={styles.submit}
          disabled={blocker !== null}
          onClick={submit}
        >
          {blocker ?? "Deposit privately"}
        </button>
        <p className={yieldStyles.powered}>
          Powered by
          <BrandLogo name={PRIVACY_POOLS.logo} size={16} className={yieldStyles.logo} />
          Privacy Pools yield
        </p>
      </section>
      <section className={`${surface.card} ${yieldStyles.vaults}`} aria-labelledby="vaults-title">
        <header className={yieldStyles.header}>
          <h2 id="vaults-title" className={surface.title}>
            Yield vaults
          </h2>
          <span className={yieldStyles.total}>Live from Aave and the pool</span>
        </header>
        <div className={yieldStyles.list}>
          {vaults.map((item) => (
            <VaultCard
              key={item.config.id}
              vault={item}
              selected={item.config.id === vault?.config.id}
              onSelect={() => {
                setVaultId(item.config.id);
                setAmount("");
              }}
            />
          ))}
          {vaults.length === 0 && (
            <p className={surface.muted}>
              {network.name === "mainnet" && loading
                ? "Reading vaults from chain"
                : "Privacy Pools yield is live on mainnet only"}
            </p>
          )}
        </div>
        <p className={surface.muted}>
          Yield positions stay inside the shielded pool and cannot be batched or used for stealth
          withdrawals
        </p>
      </section>
      <ConfirmModal
        draft={draft}
        quote={quote}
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
