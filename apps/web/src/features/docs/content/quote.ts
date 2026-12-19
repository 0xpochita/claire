import type { DocPage } from "../types";

export const QUOTE_PAGE: DocPage = {
  slug: "quote",
  title: "router.quote",
  group: "SDK reference",
  description: "Request a quote from every route for one payment and receive a ranked list.",
  intro: [
    "`router.quote` sends one payment request to every route in parallel and resolves with a `RouteQuote[]`, ranked as described in [How routing works](/docs/how-routing-works). It never moves funds and never asks the wallet for a signature.",
  ],
  sections: [
    {
      id: "usage",
      title: "Usage",
      blocks: [
        {
          type: "code",
          language: "ts",
          code: `const quotes = await router.quote({
  kind: "swap",
  chain: "bnb",
  token: "USDT",
  outputToken: "BNB",
  amount: 25_000000000000000000n,
  recipient: "0x2d4b…0e58",
  account: "0x7a1c…94d0",
  signal: controller.signal,
});`,
        },
      ],
    },
    {
      id: "request",
      title: "Request",
      blocks: [
        {
          type: "table",
          head: ["Field", "Type", "Description"],
          rows: [
            [
              "`kind`",
              '`"send" | "swap" | "shield" | "unshield" | "yield"`',
              "What the payment does. See the table below",
            ],
            ["`chain`", '`"bnb" | "ethereum" | "base"`', "The chain the funds start on"],
            ["`token`", '`"USDT" | "USDC" | "BNB" | "ETH"`', "The input token"],
            [
              "`outputToken`",
              "Token symbol, optional",
              "The token to receive. Required for `swap`",
            ],
            ["`amount`", "`bigint`", "The input amount in the token's base units"],
            [
              "`recipient`",
              "`string`, optional",
              "A `0x` address. AnomaPay sends expect an AnomaPay Pay Address. Defaults to `account` for swaps and unshields",
            ],
            [
              "`account`",
              "`0x${string}`, optional",
              "The connected wallet. NEAR Intents needs it as the refund address",
            ],
            ["`signal`", "`AbortSignal`, optional", "Cancels every pending route quote"],
          ],
        },
        { type: "heading", text: "Payment kinds" },
        {
          type: "table",
          head: ["Kind", "Meaning"],
          rows: [
            ["`shield`", "Move public funds from the wallet into the route's private balance"],
            ["`send`", "Pay a recipient privately"],
            ["`unshield`", "Withdraw a private balance to a public address"],
            ["`swap`", "Exchange one token for another without linking the two sides"],
            ["`yield`", "Deposit into a private yield vault. Privacy Pools only"],
          ],
        },
        {
          type: "callout",
          tone: "note",
          text: "Decimals differ per chain. USDT and USDC have 18 decimals on BNB Chain and 6 on Ethereum and Base. Read the token's decimals from `NETWORKS` instead of hard coding them.",
        },
      ],
    },
    {
      id: "route-quote",
      title: "RouteQuote",
      blocks: [
        {
          type: "code",
          language: "ts",
          code: `type RouteQuote = {
  id: string;
  route: { id: string; name: string; hides: string[]; leaks: string[]; trust: string[] };
  status: "ready" | "unavailable";
  reason?: string;
  receive: bigint;
  receiveToken: string;
  receiveDecimals: number;
  feeUsd: number;
  etaSeconds: { min: number; max: number };
  score: number;
  best: boolean;
  expiresAt: number;
};`,
        },
        {
          type: "table",
          head: ["Field", "Description"],
          rows: [
            ["`id`", "A unique id for this quote. Pass the whole quote to `send` or `execute`"],
            ["`route`", "The route that produced the quote, with its privacy metadata"],
            ["`status`", "`ready` when the route can execute, `unavailable` otherwise"],
            [
              "`reason`",
              "Why the route cannot serve the payment. Set when `status` is `unavailable`",
            ],
            ["`receive`", "What the recipient gets, in base units of `receiveToken`"],
            ["`receiveToken`", "The token the recipient gets"],
            ["`receiveDecimals`", "Decimals of `receiveToken`, for formatting `receive`"],
            ["`feeUsd`", "Route fees in USD, such as relayer, protocol and swap fees"],
            ["`etaSeconds`", "Expected time to completion as a range"],
            ["`score`", "The ranking score between 0 and 1"],
            ["`best`", "`true` for the recommended quote only"],
            ["`expiresAt`", "Unix time in milliseconds after which the quote must be refreshed"],
          ],
        },
      ],
    },
    {
      id: "rendering-quotes",
      title: "Rendering quotes",
      blocks: [
        {
          type: "paragraph",
          text: "Show every route, including the unavailable ones. Users trust a recommendation more when they can see the alternatives and the reasons they were ruled out.",
        },
        {
          type: "code",
          language: "ts",
          code: `import { formatUnits } from "viem";

for (const quote of quotes) {
  if (quote.status === "unavailable") {
    console.log(quote.route.name, "unavailable:", quote.reason);
    continue;
  }
  console.log(
    quote.best ? "Recommended" : "",
    quote.route.name,
    formatUnits(quote.receive, quote.receiveDecimals),
    quote.receiveToken,
    \`fee $\${quote.feeUsd.toFixed(2)}\`,
    \`\${quote.etaSeconds.min}-\${quote.etaSeconds.max}s\`,
    "hides",
    quote.route.hides.join(", "),
  );
}`,
        },
      ],
    },
  ],
};
