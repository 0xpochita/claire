import type { DocPage } from "../types";

export const NYM_MIXNET_PAGE: DocPage = {
  slug: "nym-mixnet",
  title: "Nym mixnet transport",
  group: "Privacy",
  description:
    "Hide the user's IP address from RPCs, relayers and quote services by sending every router request through the Nym mixnet.",
  intro: [
    "Route privacy protects what happens on chain. It does nothing about the network: every RPC call, relayer quote and price request still reveals the user's IP address to whoever answers it. The Nym mixnet closes that gap by sending requests through several mix nodes that reorder and delay packets, so the service at the other end sees a Nym gateway instead of the user.",
  ],
  sections: [
    {
      id: "pass-mix-fetch",
      title: "Pass mixFetch as fetch",
      blocks: [
        {
          type: "paragraph",
          text: "`@nymproject/mix-fetch` exposes a drop-in replacement for `fetch`. Set up the tunnel once, then hand `mixFetch` to the router. The router uses its `fetch` option for every HTTP call it makes.",
        },
        {
          type: "code",
          language: "bash",
          title: "Terminal",
          code: "pnpm add @nymproject/mix-fetch",
        },
        {
          type: "code",
          language: "ts",
          title: "router.ts",
          code: `import { createRouter } from "@claire/router";
import { mixFetch, setupMixTunnel } from "@nymproject/mix-fetch";

await setupMixTunnel();

export const router = createRouter({
  network: "mainnet",
  provider: window.ethereum,
  fetch: mixFetch,
});`,
        },
      ],
    },
    {
      id: "relative-endpoints",
      title: "Relative endpoints",
      blocks: [
        {
          type: "paragraph",
          text: "The mixnet carries HTTPS requests to absolute URLs. If your endpoints are relative paths such as `/api/rpc/56`, wrap `mixFetch` so it resolves them against your origin, and decide what happens when the tunnel is not ready.",
        },
        {
          type: "code",
          language: "ts",
          title: "private-fetch.ts",
          code: `import { mixFetch } from "@nymproject/mix-fetch";

export async function privateFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : input.toString(), window.location.origin);
  if (url.protocol !== "https:") {
    return fetch(url, init);
  }
  return mixFetch(url.toString(), init);
}`,
        },
        {
          type: "callout",
          tone: "note",
          text: "The Claire app falls back to a direct request when the tunnel fails, and counts routed and direct calls so the user can see what happened. Whether to fall back or fail closed is a product decision. Make it explicit.",
        },
      ],
    },
    {
      id: "what-nym-hides",
      title: "What Nym hides",
      blocks: [
        {
          type: "table",
          head: ["Observer", "Without Nym", "With Nym"],
          rows: [
            ["RPC provider", "User IP and every address queried", "A Nym gateway and the queries"],
            [
              "Relayers and solvers",
              "User IP and the payment request",
              "A Nym gateway and the request",
            ],
            ["Your own proxy", "User IP", "A Nym gateway"],
            ["The chain", "Unchanged", "Unchanged"],
          ],
        },
      ],
    },
    {
      id: "limits",
      title: "Limits",
      blocks: [
        {
          type: "list",
          items: [
            "Transactions the wallet broadcasts go through the wallet's own RPC, not through the router's `fetch`.",
            "Some protocol SDKs open their own connections. The Privacy Pools SDK reaches its RPC, relayer, the ASP and IPFS directly, and the Hinkal and Zama SDKs make some requests of their own.",
            "Plain HTTP requests, such as a local development server, cannot use the mixnet and go direct.",
            "The mixnet adds latency. Expect quotes to take a few seconds longer.",
          ],
        },
      ],
    },
  ],
};
