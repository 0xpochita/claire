import type { RouteId } from "@claire/router";

import { BrandLogo } from "@/components/brand-logo";

import { findRoute } from "../services/catalog";
import { CopyButton } from "./copy-button";
import table from "./data-table.module.css";
import styles from "./receive-panel.module.css";

const ADDRESS_ROUTES: { id: RouteId; note: string }[] = [
  { id: "privacy-pools", note: "Private transfer once your pool account is registered" },
  { id: "hinkal", note: "Private routing from any sender to this address" },
  { id: "near", note: "Confidential payout to this address on BNB Chain" },
  { id: "zama", note: "Encrypted amount to this address on BSC testnet" },
];

type ReceivePanelProps = {
  address: string;
};

export function ReceivePanel({ address }: ReceivePanelProps) {
  return (
    <div className={styles.panel}>
      <div className={styles.addressBar}>
        <code className={styles.address}>{address}</code>
        <CopyButton value={address} />
      </div>
      <p className={styles.hint}>Senders can reach this address privately through these routes</p>
      <div className={table.scroll}>
        <table className={table.table}>
          <thead>
            <tr>
              <th>Route</th>
              <th>How it arrives</th>
            </tr>
          </thead>
          <tbody>
            {ADDRESS_ROUTES.map((item) => {
              const route = findRoute(item.id);
              return (
                <tr key={item.id}>
                  <td>
                    <span className={table.inline}>
                      <BrandLogo name={route.logo} size={20} className={table.logo} />
                      {route.name}
                    </span>
                  </td>
                  <td className={table.muted}>{item.note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
