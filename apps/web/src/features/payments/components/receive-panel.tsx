"use client";

import { useState } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { formatAmount, shortenHex } from "@/lib/format";

import {
  findChain,
  findRoute,
  findToken,
  PENDING_CLAIMS,
  ROUTES,
  SHIELDED_ADDRESSES,
} from "../services/catalog";
import { CopyButton } from "./copy-button";
import table from "./data-table.module.css";
import styles from "./receive-panel.module.css";
import { TokenAvatar } from "./token-avatar";

export function ReceivePanel() {
  const [link, setLink] = useState("");
  const [linkClaimed, setLinkClaimed] = useState(false);
  const [claimed, setClaimed] = useState<string[]>([]);
  const pending = PENDING_CLAIMS.filter((claim) => !claimed.includes(claim.id));
  const linkValid =
    /^https?:\/\/\S+#\S+$/.test(link.trim()) || link.trim().startsWith("claire.app/c#");

  return (
    <div className={styles.panel}>
      <div className={styles.claimBar}>
        <input
          className={styles.input}
          placeholder="Paste a claim link  claire.app/c#…"
          aria-label="Claim link"
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
            setLinkClaimed(false);
          }}
        />
        <button
          type="button"
          className={table.action}
          disabled={!linkValid}
          onClick={() => {
            setLink("");
            setLinkClaimed(true);
          }}
        >
          Claim
        </button>
      </div>
      <p className={styles.hint}>
        {linkClaimed
          ? "Funds were claimed into your shielded balance"
          : "The key stays in the link fragment and never reaches a server"}
      </p>
      <h3 className={styles.heading}>Pending claims</h3>
      <div className={table.scroll}>
        <table className={table.table}>
          <thead>
            <tr>
              <th>Network</th>
              <th>Amount</th>
              <th>From</th>
              <th>Route</th>
              <th>Expires</th>
              <th className={table.end}>Action</th>
            </tr>
          </thead>
          <tbody>
            {pending.map((claim) => {
              const token = findToken(claim.token);
              const chain = findChain(claim.chainId);
              const route = findRoute(claim.routeId);
              return (
                <tr key={claim.id}>
                  <td>
                    <BrandLogo name={chain.logo} size={20} className={table.logo} />
                  </td>
                  <td>
                    <span className={table.asset}>
                      <TokenAvatar token={token} chain={chain} size={30} />
                      <strong>
                        {formatAmount(claim.amount)} {token.symbol}
                      </strong>
                    </span>
                  </td>
                  <td className={`${table.muted} ${table.mono}`}>{claim.from}</td>
                  <td>
                    <span className={table.inline}>
                      <BrandLogo name={route.logo} size={20} className={table.logo} />
                      {route.name}
                    </span>
                  </td>
                  <td>
                    <span className={table.pill}>{claim.expiresInHours}h</span>
                  </td>
                  <td className={table.end}>
                    <button
                      type="button"
                      className={table.action}
                      onClick={() => setClaimed((ids) => [...ids, claim.id])}
                    >
                      Claim
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {pending.length === 0 && <p className={table.empty}>No pending claims</p>}
      </div>
      <h3 className={styles.heading}>Shielded addresses</h3>
      <div className={table.scroll}>
        <table className={table.table}>
          <thead>
            <tr>
              <th>Route</th>
              <th>Networks</th>
              <th>Address</th>
              <th>Hides</th>
              <th className={table.end}>Action</th>
            </tr>
          </thead>
          <tbody>
            {ROUTES.map((route) => {
              const address = SHIELDED_ADDRESSES[route.id] ?? "";
              return (
                <tr key={route.id}>
                  <td>
                    <span className={table.inline}>
                      <BrandLogo name={route.logo} size={22} className={table.logo} />
                      {route.name}
                    </span>
                  </td>
                  <td>
                    <span className={table.logos}>
                      {route.chains.map((chainId) => (
                        <BrandLogo
                          key={chainId}
                          name={findChain(chainId).logo}
                          size={20}
                          className={table.logo}
                        />
                      ))}
                    </span>
                  </td>
                  <td className={table.mono}>{shortenHex(address, 10, 6)}</td>
                  <td>
                    <span className={table.badge}>{route.hides.join(" · ")}</span>
                  </td>
                  <td className={table.end}>
                    <CopyButton value={address} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
