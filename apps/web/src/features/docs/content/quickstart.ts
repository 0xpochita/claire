import type { DocPage } from "../types";

export const QUICKSTART_PAGE: DocPage = {
  slug: "quickstart",
  title: "Quickstart",
  group: "Getting started",
  description:
    "Install the router, request quotes for a payment and send it through the best route.",
  intro: [
    "This guide takes you from an empty project to a private USDT payment on BNB Chain. It assumes a browser app with an injected EIP-1193 wallet such as MetaMask or Rabby.",
  ],
  sections: [
    {
      id: "install",
      title: "Install",
      blocks: [
        {
          type: "paragraph",
          text: "`@claire/router` is a workspace package in the [Claire monorepo](https://github.com/0xpochita/claire). Inside the repository, add it to any app or package with pnpm:",
        },
        {
          type: "code",
          language: "bash",
          title: "Terminal",
          code: "pnpm add @claire/router --workspace",
        },
        {
          type: "callout",
          tone: "note",
          text: "The package is not published to npm yet. The npm release is coming; until then, install it from the monorepo as shown above.",
        },
        {
          type: "paragraph",
          text: "The package ships TypeScript source. In a Next.js app, add it to `transpilePackages`:",
        },
        {
          type: "code",
          language: "ts",
          title: "next.config.ts",
          code: `const nextConfig = {
  transpilePackages: ["@claire/router"],
};

export default nextConfig;`,
        },
      ],
    },
    {
      id: "create-a-router",
      title: "Create a router",
      blocks: [
        {
          type: "paragraph",
          text: "Create one router per app and reuse it. It needs the network to quote against and the wallet provider that will sign transactions.",
        },
        {
          type: "code",
          language: "ts",
          title: "router.ts",
          code: `import { createRouter } from "@claire/router";

export const router = createRouter({
  network: "mainnet",
  provider: window.ethereum,
});`,
        },
      ],
    },
    {
      id: "send-a-payment",
      title: "Send a payment",
      blocks: [
        {
          type: "paragraph",
          text: "Ask every route for a quote, take the best one and send it. Amounts are always `bigint` values in the token's base units. USDT on BNB Chain has 18 decimals, so 25 USDT is `25_000000000000000000n`.",
        },
        {
          type: "code",
          language: "ts",
          title: "send.ts",
          code: `import { router } from "./router";

const [account] = await window.ethereum.request({ method: "eth_requestAccounts" });

const quotes = await router.quote({
  kind: "send",
  chain: "bnb",
  token: "USDT",
  amount: 25_000000000000000000n,
  recipient: "0x2d4b…0e58",
  account,
});

const [best] = quotes;
if (best?.status !== "ready") {
  throw new Error(best?.reason ?? "No route can serve this payment");
}

const receipt = await router.send(best, {
  account,
  onStep: (step) => console.log(step.label),
});`,
        },
        {
          type: "paragraph",
          text: "Quotes come back ranked. Every ready quote is sorted by score and the first one is marked `best: true`. Routes that cannot serve the payment are still listed after the ready ones, with a `reason` you can show to the user.",
        },
      ],
    },
    {
      id: "show-the-receipt",
      title: "Show the receipt",
      blocks: [
        {
          type: "paragraph",
          text: "`router.send` resolves with a privacy receipt. Show the user what the route hid and what stayed public, not only the transaction hash.",
        },
        {
          type: "code",
          language: "ts",
          title: "receipt",
          code: `{
  route: "hinkal",
  kind: "send",
  chain: "bnb",
  token: "USDT",
  amount: 25000000000000000000n,
  txHash: "0x9f3a…c21e",
  simulated: false,
  hides: ["sender", "receiver", "amount"],
  leaks: ["Deposit into the pool"],
  trust: ["Proving enclave"],
  checks: [],
  createdAt: "2026-12-19T10:24:00.000Z"
}`,
        },
      ],
    },
    {
      id: "try-it-without-funds",
      title: "Try it without moving funds",
      blocks: [
        {
          type: "paragraph",
          text: "Pass `simulate: true` to `createRouter` to run the same flow as a dry run against live chain state. No transaction is sent and no signature that can move funds is requested. The receipt comes back with `simulated: true` and a list of the checks that passed.",
        },
        {
          type: "code",
          language: "ts",
          code: `const router = createRouter({
  network: "mainnet",
  provider: window.ethereum,
  simulate: true,
});`,
        },
        {
          type: "paragraph",
          text: "Read [Simulation](/docs/simulation) for exactly what is checked on each route.",
        },
      ],
    },
    {
      id: "next-steps",
      title: "Next steps",
      blocks: [
        {
          type: "list",
          items: [
            "Route every request through the Nym mixnet with the [`fetch` option](/docs/nym-mixnet).",
            "Keep API keys on your server with [self-hosted proxies](/docs/self-hosting).",
            "Review every option in the [createRouter reference](/docs/create-router).",
          ],
        },
      ],
    },
  ],
};
