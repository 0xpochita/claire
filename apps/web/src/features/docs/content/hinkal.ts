import type { DocPage } from "../types";

export const HINKAL_PAGE: DocPage = {
  slug: "hinkal",
  title: "Hinkal",
  group: "Routes",
  description: "A shielded pool on BNB Chain with private transfers, withdrawals and LiFi swaps.",
  intro: [
    "Hinkal is a shielded pool with its own private accounts. Funds deposited into Hinkal can be sent to another Hinkal user, withdrawn to any address or swapped through LiFi without revealing the sender, the receiver or the amount. Claire uses `@hinkal/common`.",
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
            ["Route id", "`hinkal`"],
            ["Kinds", "`shield`, `send`, `unshield`, `swap`"],
            ["Chain", "BNB Chain, mainnet only"],
            ["Tokens", "USDT, USDC, BNB"],
            ["Hides", "Sender, receiver, amount"],
            ["Public", "Deposit into the pool"],
            ["Trust", "Proving enclave"],
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      title: "How it works",
      blocks: [
        {
          type: "paragraph",
          text: "Every payment starts with a Hinkal sign-in, a wallet signature that derives the user's Hinkal keys. What follows depends on the kind:",
        },
        {
          type: "list",
          items: [
            "**Shield** approves the token and deposits it into the pool in one flow.",
            "**Send to a 0x address** deposits from the wallet and schedules a relayed withdrawal to the recipient, so funds that start public still arrive without a visible link.",
            "**Send to a Hinkal recipient** generates a proof and transfers inside the pool.",
            "**Unshield** generates a proof and withdraws to the recipient, or to `account` when no recipient is set.",
            "**Swap** fetches a fresh LiFi price from Hinkal, proves the swap and executes it from the private balance.",
          ],
        },
      ],
    },
    {
      id: "fees-and-timing",
      title: "Fees and timing",
      blocks: [
        {
          type: "table",
          head: ["Kind", "Fee", "ETA"],
          rows: [
            ["`shield`", "None beyond gas", "30 to 90 seconds"],
            ["`send`, `unshield`", "0.25% of the amount", "30 to 90 seconds"],
            ["`swap`", "0.35% of the amount, taken from the output", "60 to 180 seconds"],
          ],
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
            "Proofs are generated in a proving enclave operated by Hinkal, which is listed as a trust assumption.",
            "A send to a public address polls the relayed withdrawal every five seconds for up to fifteen minutes before it gives up.",
            "In a simulation the Hinkal deposit call is skipped, because its calldata only exists after a real SDK session. The approval is still simulated.",
          ],
        },
      ],
    },
  ],
};
