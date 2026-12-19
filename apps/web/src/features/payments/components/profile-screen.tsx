"use client";

import { useState } from "react";

import { useNetwork } from "@/features/network";
import { ConnectButton, useWallet } from "@/features/wallet";
import { formatUsd } from "@/lib/format";

import { usePrices } from "../hooks/use-prices";
import { usePublicBalances } from "../hooks/use-public-balances";
import { useReceipts } from "../hooks/use-receipts";
import { findChain, findToken } from "../services/catalog";
import type { PaymentKind, Receipt } from "../types";
import { type AssetRow, AssetsTable } from "./assets-table";
import { CopyButton } from "./copy-button";
import { SearchIcon } from "./icons/search-icon";
import { ModeTabs } from "./mode-tabs";
import styles from "./profile-screen.module.css";
import { ReceiptModal } from "./receipt-modal";
import { ReceiptsTable } from "./receipts-table";
import { ReceivePanel } from "./receive-panel";
import { WalletAvatar } from "./wallet-avatar";

type Tab = "assets" | "receive" | "receipts";
type KindFilter = "all" | PaymentKind;

const TABS: { id: Tab; label: string }[] = [
  { id: "assets", label: "Assets" },
  { id: "receive", label: "Receive" },
  { id: "receipts", label: "Receipts" },
];

const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "send", label: "Send" },
  { id: "swap", label: "Swap" },
  { id: "shield", label: "Shield" },
  { id: "unshield", label: "Unshield" },
  { id: "yield", label: "Yield" },
];

function matches(query: string, values: string[]) {
  const value = query.trim().toLowerCase();
  return value === "" || values.some((item) => item.toLowerCase().includes(value));
}

export function ProfileScreen() {
  const { account } = useWallet();
  const network = useNetwork();
  const prices = usePrices();
  const { balances, loading } = usePublicBalances();
  const history = useReceipts();
  const [tab, setTab] = useState<Tab>("assets");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [open, setOpen] = useState<Receipt | null>(null);

  const allRows: AssetRow[] = balances
    .map((balance) => ({
      chainId: balance.chainId,
      token: balance.token,
      amount: balance.amount,
      valueUsd: balance.amount * (prices[balance.token] ?? 0),
    }))
    .filter((row) => row.amount > 0)
    .sort((left, right) => right.valueUsd - left.valueUsd);

  const rows = allRows.filter((row) =>
    matches(query, [row.token, findToken(row.token).name, findChain(row.chainId).name]),
  );

  const receipts = history.filter(
    (receipt) =>
      (kind === "all" || receipt.kind === kind) &&
      matches(query, [
        receipt.token.symbol,
        receipt.route.name,
        receipt.chain.name,
        receipt.recipient,
        receipt.kind,
      ]),
  );

  const totalUsd = allRows.reduce((sum, row) => sum + row.valueUsd, 0);

  if (!account) {
    return (
      <div className={styles.screen}>
        <header className={styles.header}>
          <div className={styles.titles}>
            <h1>Profile</h1>
            <p>Connect a wallet to read your balances and receipts</p>
          </div>
          <ConnectButton />
        </header>
      </div>
    );
  }

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <div className={styles.titles}>
          <h1>Profile</h1>
          <p>Your balances receive address and receipts on {network.name}</p>
          <div className={styles.address}>
            <WalletAvatar address={account} />
            <code>{account}</code>
            <CopyButton value={account} variant="icon" />
          </div>
        </div>
        <div className={styles.pills}>
          <span className={styles.pill}>
            Wallet <strong>{formatUsd(totalUsd)}</strong>
          </span>
          <span className={styles.pill}>
            Receipts <strong>{history.length}</strong>
          </span>
        </div>
      </header>
      <section className={styles.card} aria-label="Profile">
        <div className={styles.toolbar}>
          <div className={styles.filters}>
            <ModeTabs
              label="Profile section"
              options={TABS}
              value={tab}
              onChange={(next) => {
                setTab(next);
                setQuery("");
              }}
            />
            {tab === "receipts" && (
              <ModeTabs
                label="Receipt type"
                options={KIND_FILTERS}
                value={kind}
                onChange={setKind}
              />
            )}
          </div>
          {tab !== "receive" && (
            <label className={styles.search}>
              <SearchIcon />
              <input
                placeholder={tab === "assets" ? "Filter assets" : "Filter receipts"}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          )}
        </div>
        {tab === "assets" && <AssetsTable rows={rows} loading={loading} />}
        {tab === "receive" && <ReceivePanel address={account} />}
        {tab === "receipts" && <ReceiptsTable receipts={receipts} onOpen={setOpen} />}
      </section>
      <ReceiptModal receipt={open} onClose={() => setOpen(null)} />
    </div>
  );
}
