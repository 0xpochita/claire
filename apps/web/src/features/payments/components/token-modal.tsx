"use client";

import { useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { formatAmount, formatUsd } from "@/lib/format";

import { CHAINS, getBalance, TOKENS } from "../services/catalog";
import type { ChainId, Token, TokenSymbol } from "../types";
import { SearchIcon } from "./icons/search-icon";
import { Modal } from "./modal";
import { TokenAvatar } from "./token-avatar";
import styles from "./token-modal.module.css";

type TokenModalProps = {
  open: boolean;
  chainId: ChainId;
  onClose: () => void;
  onSelect: (chainId: ChainId, token: TokenSymbol) => void;
};

function matches(token: Token, query: string) {
  const value = query.trim().toLowerCase();
  return (
    value === "" ||
    token.symbol.toLowerCase().includes(value) ||
    token.name.toLowerCase().includes(value)
  );
}

export function TokenModal({ open, chainId, onClose, onSelect }: TokenModalProps) {
  const [query, setQuery] = useState("");
  const [activeChain, setActiveChain] = useState(chainId);
  const chain = CHAINS.find((item) => item.id === activeChain) ?? CHAINS[0]!;
  const tokens = TOKENS.filter((token) => matches(token, query));
  const ranked = [...tokens].sort(
    (left, right) =>
      getBalance(activeChain, right.symbol) * right.priceUsd -
      getBalance(activeChain, left.symbol) * left.priceUsd,
  );

  return (
    <Modal open={open} title="Select a token" onClose={onClose}>
      <label className={styles.search}>
        <SearchIcon />
        <input
          placeholder="Search name or symbol"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className={styles.chains} role="radiogroup" aria-label="Chain">
        {CHAINS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={item.id === activeChain}
            aria-label={item.name}
            title={item.name}
            className={styles.chain}
            onClick={() => setActiveChain(item.id)}
          >
            <BrandLogo name={item.logo} size={22} className={styles.round} />
          </button>
        ))}
      </div>
      <p className={styles.caption}>Common tokens</p>
      <div className={styles.common}>
        {TOKENS.map((token) => (
          <button
            key={token.symbol}
            type="button"
            className={styles.tile}
            onClick={() => onSelect(activeChain, token.symbol)}
          >
            <TokenAvatar token={token} chain={chain} size={30} />
            <span>{token.symbol}</span>
          </button>
        ))}
      </div>
      <p className={styles.caption}>Tokens on {chain.name}</p>
      <ul className={styles.list}>
        {ranked.map((token) => {
          const balance = getBalance(activeChain, token.symbol);
          return (
            <li key={token.symbol}>
              <button
                type="button"
                className={styles.row}
                onClick={() => onSelect(activeChain, token.symbol)}
              >
                <TokenAvatar token={token} chain={chain} size={36} />
                <span className={styles.name}>
                  <strong>{token.symbol}</strong>
                  <small>{token.name}</small>
                </span>
                <span className={styles.balance}>
                  <strong>{formatAmount(balance)}</strong>
                  <small>{formatUsd(balance * token.priceUsd)}</small>
                </span>
              </button>
            </li>
          );
        })}
        {ranked.length === 0 && <li className={styles.empty}>No tokens match this search</li>}
      </ul>
    </Modal>
  );
}
