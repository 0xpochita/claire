"use client";

import { useState } from "react";

import { formatUsd } from "@/lib/format";

import { getAssetRows, getTotals } from "../services/balance-service";
import { findChain, findToken, RECEIPT_HISTORY, WALLET_ADDRESS } from "../services/catalog";
import type { PaymentKind, Receipt } from "../types";
import { AssetsTable } from "./assets-table";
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

const ROWS = getAssetRows();
const TOTALS = getTotals(ROWS);

function matches(query: string, values: string[]) {
  const value = query.trim().toLowerCase();
  return value === "" || values.some((item) => item.toLowerCase().includes(value));
}

export function ProfileScreen() {
  const [tab, setTab] = useState<Tab>("assets");
  const [query, setQuery] = useState("");
  const [shieldedOnly, setShieldedOnly] = useState(false);
  const [kind, setKind] = useState<KindFilter>("all");
  const [open, setOpen] = useState<Receipt | null>(null);

  const rows = ROWS.filter(
    (row) =>
      (!shieldedOnly || row.shieldedAmount > 0) &&
      matches(query, [row.token, findToken(row.token).name, findChain(row.chainId).name]),
  );
  const receipts = RECEIPT_HISTORY.filter(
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
  const total = TOTALS.publicUsd + TOTALS.shieldedUsd;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <div className={styles.titles}>
          <h1>Profile</h1>
          <p>Your private balances receive addresses and receipts in one place</p>
          <div className={styles.address}>
            <WalletAvatar address={WALLET_ADDRESS} />
            <code>{WALLET_ADDRESS}</code>
            <CopyButton value={WALLET_ADDRESS} variant="icon" />
          </div>
        </div>
        <div className={styles.pills}>
          <span className={styles.pill}>
            Public <strong>{formatUsd(TOTALS.publicUsd)}</strong>
          </span>
          <span className={styles.pill}>
            Shielded <strong>{formatUsd(TOTALS.shieldedUsd)}</strong>
          </span>
          <span className={styles.pill}>
            Total <strong>{formatUsd(total)}</strong>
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
            {tab === "assets" && (
              <button
                type="button"
                role="switch"
                aria-checked={shieldedOnly}
                className={styles.toggle}
                onClick={() => setShieldedOnly(!shieldedOnly)}
              >
                Shielded only
                <span className={styles.switch}>
                  <span />
                </span>
              </button>
            )}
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
        {tab === "assets" && <AssetsTable rows={rows} />}
        {tab === "receive" && <ReceivePanel />}
        {tab === "receipts" && <ReceiptsTable receipts={receipts} onOpen={setOpen} />}
      </section>
      <ReceiptModal receipt={open} onClose={() => setOpen(null)} />
    </div>
  );
}
