import type { DocPage } from "../types";

export const NEAR_INTENTS_PAGE: DocPage = {
  slug: "near-intents",
  title: "NEAR Intents",
  group: "Routes",
  description:
    "Cross-asset sends and swaps through the NEAR Intents 1Click API, settled on the private shard when confidential mode is available.",
  intro: [
    "NEAR Intents settles swaps and transfers through a network of solvers. The 1Click API wraps it in a simple flow: request a quote, deposit to the address it returns, and the solver pays out to the recipient. With confidential mode, settlement happens on a permissioned private shard, so the link between the deposit and the payout is not public.",
  ],
  sections: [
    {
      id: "at-a-glance",
      title: "At a glance",
      blocks: [
        {
          type: "table",
          head: ["Property", "Value"],
          rows: [
            ["Route id", "`near`"],
            ["Kinds", "`send`, `swap`"],
            ["Chain", "BNB Chain, mainnet only"],
            ["Tokens", "BNB, USDT, USDC"],
            ["Hides", "Sender, receiver, amount"],
            ["Public", "Origin deposit and destination payout"],
            ["Trust", "Permissioned private shard"],
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      title: "How it works",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "The router requests a 1Click quote with an exact input amount, 1% slippage and a ten minute deposit window. `account` is the refund address on BNB Chain, which is why the route needs a connected wallet.",
            "1Click returns a one time deposit address. The user confirms a token transfer to it in the wallet.",
            "The router waits for the deposit to confirm on BNB Chain and submits its hash to 1Click.",
            "A solver settles the intent and pays the recipient. The router polls the status every three seconds for up to thirty minutes.",
          ],
        },
        {
          type: "paragraph",
          text: "For a `swap` without a recipient, the output is paid back to `account`.",
        },
      ],
    },
    {
      id: "confidential-mode",
      title: "Confidential mode",
      blocks: [
        {
          type: "paragraph",
          text: "Every quote first asks 1Click for confidential settlement. Confidential quotes need a partner key, `ONE_CLICK_JWT`, on your proxy and a 1Click user session. When 1Click refuses the confidential request, the router falls back to a public quote and stops asking for confidential quotes for ten minutes.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "Public fallback",
          text: "A payment that falls back settles publicly on NEAR Intents. The settlement step is labelled `Settling on NEAR Intents` instead of `Settling on NEAR private shard`, the receipt says so, and a simulation reports `Confidential settlement unavailable, would settle publicly`.",
        },
      ],
    },
    {
      id: "fees-and-timing",
      title: "Fees and timing",
      blocks: [
        {
          type: "paragraph",
          text: "The fee is the difference between the USD value of the input and the output in the 1Click quote, which covers solver spread and protocol fees. The ETA ranges from the quote's own time estimate to three times that estimate.",
        },
      ],
    },
    {
      id: "caveats",
      title: "Caveats",
      blocks: [
        {
          type: "list",
          items: [
            "The deposit to the 1Click address is an ordinary public transfer, and the payout is public on the destination side.",
            "If the deposit arrives below the quoted amount or after the deadline, 1Click refunds it to `account`.",
            "Keep `ONE_CLICK_JWT` on the server. Browser code should only reach 1Click through your `/api/one-click` proxy.",
          ],
        },
      ],
    },
  ],
};
