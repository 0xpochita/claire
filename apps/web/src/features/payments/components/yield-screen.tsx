"use client";

import { useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { formatAmount, formatUsd } from "@/lib/format";

import {
  findChain,
  findRoute,
  findToken,
  findVault,
  getBalance,
  YIELD_POSITIONS,
  YIELD_VAULTS,
} from "../services/catalog";
import { createTxHash } from "../services/quote-service";
import { estimateYearly, netApy, positionUsd } from "../services/yield-service";
import type { Receipt, ReceiptDraft, YieldMode } from "../types";
import { ConfirmModal } from "./confirm-modal";
import { GearIcon } from "./icons/gear-icon";
import { ModeTabs } from "./mode-tabs";
import { ReceiptModal } from "./receipt-modal";
import styles from "./send-screen.module.css";
import surface from "./surface.module.css";
import { TokenAvatar } from "./token-avatar";
import { TokenField } from "./token-field";
import { VaultCard } from "./vault-card";
import yieldStyles from "./yield-screen.module.css";

const MODES: { id: YieldMode; label: string }[] = [
  { id: "deposit", label: "Deposit" },
  { id: "withdraw", label: "Withdraw" },
];

const PRIVACY_POOLS = findRoute("privacy-pools");

export function YieldScreen() {
  const [mode, setMode] = useState<YieldMode>("deposit");
  const [vaultId, setVaultId] = useState(YIELD_VAULTS[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [viaMixnet, setViaMixnet] = useState(true);
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const vault = findVault(vaultId);
  const token = findToken(vault.asset);
  const chain = findChain(vault.chainId);
  const position = YIELD_POSITIONS[vault.id] ?? 0;
  const balance = mode === "deposit" ? getBalance(vault.chainId, vault.asset) : position;
  const numericAmount = Number(amount) || 0;
  const totalPositionUsd = YIELD_VAULTS.reduce(
    (sum, item) => sum + positionUsd(item, YIELD_POSITIONS[item.id] ?? 0),
    0,
  );

  const blocker =
    numericAmount <= 0
      ? "Enter an amount"
      : numericAmount > balance
        ? mode === "deposit"
          ? "Insufficient balance"
          : "Exceeds your position"
        : null;

  const submit = () => {
    if (blocker) {
      return;
    }
    setDraft({
      kind: "yield",
      action: mode === "deposit" ? "Deposit to yield" : "Withdraw from yield",
      route: PRIVACY_POOLS,
      chain,
      token,
      amount: numericAmount,
      recipient:
        mode === "deposit" ? `your private ${vault.symbol} position` : "your shielded balance",
      viaMixnet,
    });
  };

  return (
    <div className={styles.screen}>
      <section className={styles.widget} aria-label="Private yield">
        <div className={styles.widgetHead}>
          <ModeTabs
            label="Yield action"
            options={MODES}
            value={mode}
            onChange={(next) => {
              setMode(next);
              setAmount("");
            }}
          />
          <button type="button" className={styles.iconButton} aria-label="Yield settings">
            <GearIcon />
          </button>
        </div>
        <TokenField
          label={mode === "deposit" ? "Deposit" : "Withdraw"}
          token={token}
          chain={chain}
          balance={balance}
          amount={amount}
          onAmountChange={setAmount}
        />
        <dl className={yieldStyles.details}>
          <div>
            <dt>Vault</dt>
            <dd className={yieldStyles.withLogo}>
              <TokenAvatar token={token} chain={chain} size={20} />
              {vault.symbol} on {chain.name}
            </dd>
          </div>
          <div>
            <dt>Earns from</dt>
            <dd className={yieldStyles.withLogo}>
              <BrandLogo name="Aave" size={18} className={yieldStyles.logo} />
              {vault.underlying}
            </dd>
          </div>
          <div>
            <dt>Net APY</dt>
            <dd>{netApy(vault).toFixed(2)}%</dd>
          </div>
          <div>
            <dt>Yearly estimate</dt>
            <dd className={yieldStyles.withLogo}>
              <BrandLogo name={token.logo} size={18} className={yieldStyles.logo} />
              {formatAmount(estimateYearly(vault, numericAmount || position), 4)} {token.symbol}
            </dd>
          </div>
          <div>
            <dt>Performance fee</dt>
            <dd>{vault.feeBps / 100}% of yield</dd>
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
                onClick={() => setViaMixnet(!viaMixnet)}
              >
                <span />
              </button>
            </dd>
          </div>
        </dl>
        <button
          type="button"
          className={styles.submit}
          disabled={blocker !== null}
          onClick={submit}
        >
          {blocker ?? (mode === "deposit" ? "Deposit privately" : "Withdraw privately")}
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
          <span className={yieldStyles.total}>Your yield {formatUsd(totalPositionUsd)}</span>
        </header>
        <div className={yieldStyles.list}>
          {YIELD_VAULTS.map((item) => (
            <VaultCard
              key={item.id}
              vault={item}
              position={YIELD_POSITIONS[item.id] ?? 0}
              selected={item.id === vault.id}
              onSelect={() => {
                setVaultId(item.id);
                setAmount("");
              }}
            />
          ))}
        </div>
        <p className={surface.muted}>
          Yield positions stay inside the shielded pool and cannot be batched or used for stealth
          withdrawals
        </p>
      </section>
      <ConfirmModal
        draft={draft}
        quote={undefined}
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
