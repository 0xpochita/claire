import { BrandLogo } from "@/components/brand-logo";
import { formatAmount, formatDate, shortenHex } from "@/lib/format";

import type { Receipt } from "../types";
import table from "./data-table.module.css";
import { TokenAvatar } from "./token-avatar";

type ReceiptsTableProps = {
  receipts: Receipt[];
  onOpen: (receipt: Receipt) => void;
};

export function ReceiptsTable({ receipts, onOpen }: ReceiptsTableProps) {
  return (
    <div className={table.scroll}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>Network</th>
            <th>Amount</th>
            <th>Type</th>
            <th>Route</th>
            <th>To</th>
            <th>Date</th>
            <th className={table.end}>Receipt</th>
          </tr>
        </thead>
        <tbody>
          {receipts.map((receipt) => (
            <tr key={receipt.txHash} className={table.clickable} onClick={() => onOpen(receipt)}>
              <td>
                <BrandLogo name={receipt.chain.logo} size={20} className={table.logo} />
              </td>
              <td>
                <span className={table.asset}>
                  <TokenAvatar token={receipt.token} chain={receipt.chain} size={30} />
                  <span>
                    <strong>
                      {formatAmount(receipt.amount)} {receipt.token.symbol}
                    </strong>
                    {receipt.output && (
                      <small>
                        to {formatAmount(receipt.output.amount)} {receipt.output.token.symbol}
                      </small>
                    )}
                  </span>
                </span>
              </td>
              <td>
                <span className={table.badge}>{receipt.kind}</span>
              </td>
              <td>
                <span className={table.inline}>
                  <BrandLogo name={receipt.route.logo} size={20} className={table.logo} />
                  {receipt.route.name}
                </span>
              </td>
              <td className={table.muted}>
                {receipt.recipient.startsWith("0x")
                  ? shortenHex(receipt.recipient)
                  : receipt.recipient}
              </td>
              <td className={table.muted}>{formatDate(receipt.createdAt)}</td>
              <td className={table.end}>
                <button
                  type="button"
                  className={table.ghost}
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(receipt);
                  }}
                >
                  View {shortenHex(receipt.txHash, 4, 3)}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {receipts.length === 0 && <p className={table.empty}>No receipts match this filter</p>}
    </div>
  );
}
