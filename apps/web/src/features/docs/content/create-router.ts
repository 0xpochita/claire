import type { DocPage } from "../types";

export const CREATE_ROUTER_PAGE: DocPage = {
  slug: "create-router",
  title: "createRouter",
  group: "SDK reference",
  description:
    "Create a router instance with a network, a wallet provider, a transport and optional endpoints.",
  intro: [
    "`createRouter` returns the object you use for every quote and payment. Create it once when your app starts and share it, because routes keep SDK sessions and caches between calls.",
  ],
  sections: [
    {
      id: "usage",
      title: "Usage",
      blocks: [
        {
          type: "code",
          language: "ts",
          title: "router.ts",
          code: `import { createRouter } from "@claire/router";
import { mixFetch } from "@nymproject/mix-fetch";

export const router = createRouter({
  network: "mainnet",
  provider: window.ethereum,
  fetch: mixFetch,
  simulate: false,
  endpoints: {
    rpc: (chainId) => \`/api/rpc/\${chainId}\`,
    lifi: "/api/lifi",
    ipfs: "/api/ipfs",
    oneClick: "/api/one-click",
    prices: "/api/prices",
  },
  anomaPay: {
    backendUrl: process.env.NEXT_PUBLIC_ANOMA_BACKEND_URL,
    indexerUrl: process.env.NEXT_PUBLIC_ANOMA_INDEXER_URL,
    envioUrl: process.env.NEXT_PUBLIC_ANOMA_ENVIO_URL,
  },
});`,
        },
      ],
    },
    {
      id: "options",
      title: "Options",
      blocks: [
        {
          type: "table",
          head: ["Option", "Type", "Default", "Description"],
          rows: [
            [
              "`network`",
              '`"testnet" | "mainnet"`',
              "Required",
              "The deployment set the router quotes and executes against",
            ],
            [
              "`provider`",
              "EIP-1193 provider",
              "Not set",
              "The wallet that switches chains, signs messages and sends transactions, for example `window.ethereum`. Needed to execute payments",
            ],
            [
              "`fetch`",
              "`typeof fetch`",
              "`globalThis.fetch`",
              "Used for every HTTP call the router makes. Pass `mixFetch` to route traffic through Nym",
            ],
            [
              "`simulate`",
              "`boolean`",
              "`false`",
              "Run payments as a dry run against live chain state. See [Simulation](/docs/simulation)",
            ],
            [
              "`endpoints`",
              "`RouterEndpoints`",
              "Public endpoints",
              "Override the services the router calls. See below",
            ],
            [
              "`anomaPay`",
              "`{ backendUrl, indexerUrl, envioUrl }`",
              "Not set",
              "AnomaPay backend credentials. Without them AnomaPay answers `Backend access pending`",
            ],
          ],
        },
      ],
    },
    {
      id: "endpoints",
      title: "Endpoints",
      blocks: [
        {
          type: "paragraph",
          text: "Every endpoint is optional. The defaults are public services, which work for a prototype but expose your users' requests to rate limits and give you no place to keep API keys. In production, point each endpoint at a route handler on your own server, as described in [Self-hosting proxies](/docs/self-hosting).",
        },
        {
          type: "table",
          head: ["Endpoint", "Type", "Default", "Used by"],
          rows: [
            [
              "`rpc`",
              "`(chainId: number) => string`",
              "The chain's public RPC",
              "Every route, for reads, simulation and receipts",
            ],
            ["`lifi`", "`string`", "`https://li.quest/v1`", "Privacy Pools swaps"],
            [
              "`ipfs`",
              "`string`",
              "`https://gateway.pinata.cloud/ipfs`",
              "Privacy Pools circuit artifacts",
            ],
            [
              "`oneClick`",
              "`string`",
              "`https://1click.chaindefuser.com`",
              "NEAR Intents quotes, deposits and status",
            ],
            [
              "`prices`",
              "`string`",
              "The 1Click token feed at `<oneClick>/v0/tokens`",
              "USD values for fees and scoring",
            ],
          ],
        },
        {
          type: "paragraph",
          text: 'The router appends paths to each base URL: LiFi API paths such as `/quote` for `lifi`, `/<cid>` for `ipfs`, and `/v0/quote`, `/v0/deposit/submit` and `/v0/status` for `oneClick`. A custom `prices` endpoint must return a JSON object that maps token symbols to USD prices, such as `{ "BNB": 612.4, "USDT": 1 }`. Set `prices` whenever you proxy `oneClick`, because the default price feed is read from the same base URL.',
        },
        {
          type: "callout",
          tone: "warning",
          text: "Privacy Pools on BNB Chain reads pool history with `eth_getLogs`, which the public BNB Chain RPC does not serve. Use an archive RPC behind your `rpc` endpoint for that route.",
        },
      ],
    },
    {
      id: "return-value",
      title: "Return value",
      blocks: [
        {
          type: "table",
          head: ["Member", "Description"],
          rows: [
            [
              "`router.quote(request)`",
              "Quote every route in parallel. See [router.quote](/docs/quote)",
            ],
            [
              "`router.send(quote, options)`",
              "Execute a quote and resolve with a receipt. See [router.send](/docs/send-and-execute)",
            ],
            [
              "`router.execute(quote, options)`",
              "Execute a quote step by step as an async generator",
            ],
            [
              "`router.routes`",
              "Metadata for every route. See [Routes metadata](/docs/routes-metadata)",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "The package also exports `ROUTES`, the same metadata without a router instance, and `NETWORKS`, the chain, token and contract configuration for each network.",
        },
      ],
    },
  ],
};
