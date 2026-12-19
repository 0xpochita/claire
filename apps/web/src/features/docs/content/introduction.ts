import { SITE_URL } from "@/config/site";

import type { DocPage } from "../types";

export const INTRODUCTION_PAGE: DocPage = {
  slug: "introduction",
  title: "Introduction",
  group: "Getting started",
  description:
    "Claire is one router over the private payment protocols on EVM chains. It quotes every route, picks the best one and records what stayed hidden.",
  intro: [
    "Claire is a private payments router. You describe a payment once, with an amount, a token, a chain and a recipient, and Claire asks Privacy Pools, Hinkal, NEAR Intents, AnomaPay and Zama for a quote at the same time. Every answer comes back in the same shape: how much arrives, what it costs, how long it takes, what the route hides, what stays public and who you have to trust.",
    "You execute the recommended route, or any other route your user prefers, and Claire returns a privacy receipt that never claims more than the route provides. Every HTTP call the router makes can travel through the Nym mixnet, so RPC providers, relayers and quote services never learn the user's IP address.",
  ],
  figure: {
    src: "/docs/router-quotes-full.jpg",
    alt: "One BNB to USDT swap quoted by every route at once, with Privacy Pools ranked best",
    caption:
      "The router quotes Privacy Pools, Hinkal and NEAR Intents in parallel and explains why AnomaPay and Zama cannot serve this swap",
  },
  sections: [
    {
      id: "try-it",
      title: "Try it",
      blocks: [
        {
          type: "paragraph",
          text: `The app runs at [${SITE_URL}](${SITE_URL}). Open [the app](${SITE_URL}/app), connect a wallet and compare live quotes from every route before you write any code. Agents can read the docs as [llms.txt](${SITE_URL}/llms.txt) or [llms-full.txt](${SITE_URL}/llms-full.txt).`,
        },
      ],
    },
    {
      id: "the-core-rule",
      title: "The core rule",
      blocks: [
        {
          type: "callout",
          tone: "note",
          title: "Choose the route at entry, never hop between pools",
          text: "Claire picks one route for a payment and keeps the funds inside it. It never moves funds from one privacy pool into another.",
        },
        {
          type: "paragraph",
          text: "Inside a route, the sender, the receiver and the amount stay hidden as far as that protocol allows. Between routes, privacy breaks down: leaving one pool creates a public withdrawal and entering the next creates a public deposit, and an observer can match the two by amount and timing. Claire avoids that link by design, which is why the routing decision happens before any funds move.",
        },
      ],
    },
    {
      id: "supported-routes",
      title: "Supported routes",
      blocks: [
        {
          type: "paragraph",
          text: "Each route is an adapter around a real protocol SDK or API. The table summarises what each one protects. Every route has its own page with fees, timing and caveats.",
        },
        {
          type: "table",
          head: ["Route", "Hides", "Stays public", "Trust"],
          rows: [
            [
              "[Privacy Pools](/docs/privacy-pools)",
              "Sender, receiver, amount",
              "Deposit into the pool",
              "ASP approval",
            ],
            [
              "[Hinkal](/docs/hinkal)",
              "Sender, receiver, amount",
              "Deposit into the pool",
              "Proving enclave",
            ],
            [
              "[NEAR Intents](/docs/near-intents)",
              "Sender, receiver, amount",
              "Origin deposit and destination payout",
              "Permissioned private shard",
            ],
            [
              "[AnomaPay](/docs/anomapay)",
              "Sender, receiver, amount",
              "Deposit into the pool",
              "Prover backend builds the proof",
            ],
            ["[Zama](/docs/zama)", "Amount, balance", "Sender and receiver addresses", "None"],
          ],
        },
        {
          type: "paragraph",
          text: "Network privacy is handled separately by [Nym](/docs/nym-mixnet). It hides the IP address behind every request and works with every route.",
        },
      ],
    },
    {
      id: "when-to-use-claire",
      title: "When to use Claire",
      blocks: [
        {
          type: "list",
          items: [
            "You want private stablecoin payments in your app without integrating five protocols one by one.",
            "You need to explain to users, in plain language, what a payment hides and what it leaks.",
            "You want the same quote, send and receipt shape for shielding, sending, unshielding, swapping and private yield.",
            "You want to dry run a payment against live chain state before any funds move.",
          ],
        },
      ],
    },
    {
      id: "what-claire-is-not",
      title: "What Claire is not",
      blocks: [
        {
          type: "list",
          items: [
            "**Not a new privacy protocol.** Claire adds no cryptography of its own. Privacy comes from the underlying route, and the receipt says which one.",
            "**Not custodial.** Funds move from the user's wallet into the chosen protocol. Claire never holds keys or balances.",
            "**Not a mixer between pools.** Claire never chains routes together, for the reason explained above.",
          ],
        },
        {
          type: "callout",
          tone: "warning",
          text: "Claire is early software and has not been audited. Use a fresh wallet and small amounts.",
        },
      ],
    },
    {
      id: "next-steps",
      title: "Next steps",
      blocks: [
        {
          type: "paragraph",
          text: "Install the router and send your first private payment in the [Quickstart](/docs/quickstart). Read [How routing works](/docs/how-routing-works) to understand how quotes are ranked, or [Use with AI agents](/docs/use-with-ai-agents) to let a coding agent do the integration for you.",
        },
      ],
    },
  ],
};
