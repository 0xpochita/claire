"use client";

import { useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { useNetwork } from "@/features/network";
import { formatAmount, formatUsd } from "@/lib/format";

import { usePrices } from "../hooks/use-prices";
import { usePublicBalances } from "../hooks/use-public-balances";
import { CHAINS, TOKENS } from "../services/catalog";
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
  const [preferredChain, setActiveChain] = useState(chainId);
  const network = useNetwork();
  const prices = usePrices();
  const { balances } = usePublicBalances();
  const chains = CHAINS.filter((item) => network.chains[item.id] !== undefined);
  const chain = chains.find((item) => item.id === preferredChain) ?? chains[0] ?? CHAINS[0]!;
  const activeChain = chain.id;
  const balanceOf = (symbol: TokenSymbol) =>
    balances.find((item) => item.chainId === activeChain && item.token === symbol)?.amount ?? 0;
  const available = TOKENS.filter((token) => network.chains[activeChain]?.tokens[token.symbol]);
  const ranked = available
    .filter((token) => matches(token, query))
    .sort(
      (left, right) =>
        balanceOf(right.symbol) * (prices[right.symbol] ?? 0) -
        balanceOf(left.symbol) * (prices[left.symbol] ?? 0),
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
        {chains.map((item) => (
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
        {available.map((token) => (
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
          const balance = balanceOf(token.symbol);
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
                  <small>{formatUsd(balance * (prices[token.symbol] ?? 0))}</small>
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
