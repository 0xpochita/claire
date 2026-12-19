import type { DocPage } from "../types";

export const HOW_ROUTING_WORKS_PAGE: DocPage = {
  slug: "how-routing-works",
  title: "How routing works",
  group: "Getting started",
  description:
    "How the router quotes every route in parallel, enforces timeouts, scores each answer and explains the routes that cannot serve a payment.",
  intro: [
    "A single call to `router.quote` fans out to every route at once. Each route answers with a quote or with a reason it cannot serve the payment, and the router turns those answers into one ranked list. This page explains each stage so you can predict which route will be recommended and why.",
  ],
  figure: {
    src: "/docs/send-quotes-full.jpg",
    alt: "A private send quoted by every route with fees, timing and the reason for each unavailable route",
    caption: "Every route answers in the same shape: amount received, fee, time and what it hides",
  },
  sections: [
    {
      id: "parallel-quotes",
      title: "Parallel quotes",
      blocks: [
        {
          type: "paragraph",
          text: 'Before any network call, each route checks whether it can serve the request at all: the chain, the token, the payment kind, the recipient format and its own configuration. A route that fails this check answers immediately with `status: "unavailable"` and a reason, so a mismatch costs nothing.',
        },
        {
          type: "paragraph",
          text: "Routes that pass ask their live services for terms. Privacy Pools fetches a relayer fee or a swap route, Hinkal asks its SDK for a price, NEAR Intents requests a quote from the 1Click API, AnomaPay estimates its fee and Zama computes the wrap or transfer. All of this runs concurrently, so the total wait is the slowest route, not the sum of all of them.",
        },
      ],
    },
    {
      id: "timeouts",
      title: "Per-route timeouts",
      blocks: [
        {
          type: "paragraph",
          text: "Every route has its own time budget. A route that does not answer in time is marked unavailable with the reason `Quote timed out`, and the other routes are unaffected.",
        },
        {
          type: "table",
          head: ["Route", "Quote timeout"],
          rows: [
            ["Privacy Pools", "20 seconds"],
            ["Hinkal", "20 seconds"],
            ["NEAR Intents", "8 seconds"],
            ["AnomaPay", "8 seconds"],
            ["Zama", "8 seconds"],
          ],
        },
        {
          type: "paragraph",
          text: "Privacy Pools and Hinkal get a longer budget because their SDKs load pool state before they can price a payment. Pass an `AbortSignal` as `signal` to cancel every pending quote at once, for example when the user edits the amount.",
        },
      ],
    },
    {
      id: "scoring",
      title: "Scoring",
      blocks: [
        {
          type: "paragraph",
          text: "Each ready quote gets a score between 0 and 1. Privacy carries half of the weight, because a cheap route that leaks more is rarely what the user wants.",
        },
        {
          type: "table",
          head: ["Factor", "Weight", "How it is measured"],
          rows: [
            [
              "Privacy",
              "0.5",
              "Share of the four properties (sender, receiver, amount, balance) the route hides, minus 0.1 for each trust assumption",
            ],
            ["Speed", "0.2", "1 minus the worst case wait divided by one hour"],
            ["Cost", "0.2", "1 minus the fee in basis points of the payment divided by 50"],
            ["Fit", "0.1", "Full weight for every route that can serve the payment"],
          ],
        },
        {
          type: "code",
          language: "ts",
          title: "score",
          code: `privacy = max(0, hides.length / 4 - trust.length * 0.1)
speed   = 1 - min(etaSeconds.max / 3600, 1)
cost    = 1 - min(feeBps / 50, 1)
score   = privacy * 0.5 + speed * 0.2 + cost * 0.2 + 0.1`,
        },
        {
          type: "paragraph",
          text: "The fee in basis points is `feeUsd` divided by the USD value of the input amount. A fee of 0.5% or more scores zero on cost, and a wait of an hour or more scores zero on speed.",
        },
        { type: "heading", text: "Worked example" },
        {
          type: "paragraph",
          text: "A Hinkal send hides sender, receiver and amount and relies on one trust assumption, the proving enclave. Its worst case wait is 90 seconds and its fee is 25 basis points.",
        },
        {
          type: "code",
          language: "ts",
          title: "hinkal send",
          code: `privacy = 3 / 4 - 1 * 0.1              = 0.65
speed   = 1 - 90 / 3600                = 0.975
cost    = 1 - 25 / 50                  = 0.5
score   = 0.65 * 0.5 + 0.975 * 0.2 + 0.5 * 0.2 + 0.1 = 0.72`,
        },
      ],
    },
    {
      id: "ranking",
      title: "Ranking",
      blocks: [
        {
          type: "list",
          ordered: true,
          items: [
            "Ready quotes are sorted by score, highest first.",
            "The first ready quote is marked `best: true`. Every other quote has `best: false`.",
            "Unavailable quotes follow, each with its `reason`, so the list always contains one entry per route.",
          ],
        },
        {
          type: "paragraph",
          text: "The recommendation is a default, not a decision. Show the full list and let the user pick another ready route if they prefer a different trade-off.",
        },
      ],
    },
    {
      id: "unavailable-reasons",
      title: "Unavailable reasons",
      blocks: [
        {
          type: "paragraph",
          text: "Reasons are short, human readable strings meant to be shown directly in your UI. These are the ones you will see most often.",
        },
        {
          type: "table",
          head: ["Reason", "Route", "What it means"],
          rows: [
            ["`Quote timed out`", "Any", "The route did not answer within its timeout"],
            ["`Not on this chain`", "Privacy Pools", "The pool is deployed on a different chain"],
            ["`BNB Chain only`", "Hinkal, NEAR Intents", "The route only serves BNB Chain"],
            [
              "`Swaps and sends only`",
              "NEAR Intents",
              "1Click cannot shield, unshield or earn yield",
            ],
            ["`Connect a wallet`", "NEAR Intents", "An `account` is needed as the refund address"],
            ["`Backend access pending`", "AnomaPay", "No AnomaPay backend URL was configured"],
            [
              "`Indexer access pending`",
              "AnomaPay",
              "Sends and unshields also need the indexer URL",
            ],
            [
              "`Swaps are not supported`",
              "Zama",
              "The confidential token only shields, sends and unshields",
            ],
            [
              "`Not enough approved private balance`",
              "Privacy Pools",
              "No ASP approved notes cover the amount plus the relayer fee",
            ],
            [
              "`Minimum deposit is 0.02 BNB`",
              "Privacy Pools",
              "Deposits below the pool minimum are rejected",
            ],
          ],
        },
      ],
    },
    {
      id: "quote-expiry",
      title: "Quote expiry",
      blocks: [
        {
          type: "paragraph",
          text: "Every quote carries `expiresAt`, a Unix timestamp in milliseconds. All routes currently quote for 60 seconds. Request a fresh quote once it expires rather than sending a stale one, because relayer fees and swap prices move.",
        },
      ],
    },
  ],
};
