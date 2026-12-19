import type { DocPage } from "../types";

export const SELF_HOSTING_PAGE: DocPage = {
  slug: "self-hosting",
  title: "Self-hosting proxies",
  group: "Privacy",
  description:
    "Run thin route handlers on your own server so API keys and private RPC URLs never reach the browser.",
  intro: [
    "The router works against public endpoints out of the box, but production apps need API keys for higher limits, lower fees and confidential quotes. Those keys must never ship to the browser, where anyone can read them. The answer is a set of thin proxies on your server that add the keys and forward the request, which the router then reaches through its `endpoints` option.",
  ],
  sections: [
    {
      id: "why-server-side",
      title: "Why secrets stay server side",
      blocks: [
        {
          type: "list",
          items: [
            "Anything in client code or in a `NEXT_PUBLIC_` variable is public. A leaked `ONE_CLICK_JWT` or `LIFI_API_KEY` can be used by anyone, against your quota and your fee terms.",
            "Private RPC URLs usually embed an API key in the path. Proxying them also lets you restrict the JSON-RPC methods that can be called.",
            "A proxy validates every request at the boundary and only forwards what the router actually needs.",
            "Combined with [Nym](/docs/nym-mixnet), your proxy sees a Nym gateway instead of your user's IP address.",
          ],
        },
      ],
    },
    {
      id: "environment-variables",
      title: "Environment variables",
      blocks: [
        {
          type: "paragraph",
          text: "These are the variables the Claire app reads, from `apps/web/.env.example`. Every route that is missing its variables answers with a reason instead of breaking the app.",
        },
        {
          type: "table",
          head: ["Variable", "Side", "Purpose"],
          rows: [
            [
              "`RPC_URL_56`",
              "Server",
              "BNB Chain RPC. Privacy Pools needs an archive RPC with `eth_getLogs`",
            ],
            ["`RPC_URL_97`", "Server", "BNB Chain testnet RPC, used by Zama"],
            ["`RPC_URL_1`", "Server", "Ethereum RPC"],
            ["`RPC_URL_8453`", "Server", "Base RPC"],
            ["`RPC_URL_84532`", "Server", "Base Sepolia RPC"],
            ["`RPC_URL_11155111`", "Server", "Sepolia RPC"],
            ["`LIFI_API_KEY`", "Server", "Higher LiFi limits for Privacy Pools swaps"],
            ["`LIFI_INTEGRATOR`", "Server", "LiFi integrator name, `claire` by default"],
            [
              "`ONE_CLICK_JWT`",
              "Server",
              "NEAR Intents partner key for lower fees and confidential quotes",
            ],
            ["`NEXT_PUBLIC_ANOMA_BACKEND_URL`", "Public", "AnomaPay backend issued by Heliax"],
            [
              "`NEXT_PUBLIC_ANOMA_INDEXER_URL`",
              "Public",
              "AnomaPay indexer, needed for sends, unshields and swaps",
            ],
            ["`NEXT_PUBLIC_ANOMA_ENVIO_URL`", "Public", "AnomaPay Envio endpoint"],
          ],
        },
        {
          type: "paragraph",
          text: "An RPC variable that is not set falls back to the chain's public RPC.",
        },
      ],
    },
    {
      id: "route-handlers",
      title: "Route handlers",
      blocks: [
        {
          type: "paragraph",
          text: "The Claire app implements one Next.js route handler per service. Each one is a few lines that call a validated proxy function.",
        },
        {
          type: "table",
          head: ["Route", "Method", "What it does"],
          rows: [
            [
              "`/api/rpc/[chain-id]`",
              "POST",
              "Forwards JSON-RPC to `RPC_URL_<chain-id>` or the public RPC. Only allow-listed methods pass, including `eth_getLogs` and `eth_simulateV1`. Batches up to 50 calls, 30 second timeout",
            ],
            [
              "`/api/lifi/[...path]`",
              "GET, POST",
              "Forwards to `https://li.quest/v1` for `quote`, `status`, `tools`, `tokens` and `chains`, adding the API key and integrator",
            ],
            [
              "`/api/ipfs/[cid]`",
              "GET",
              "Fetches circuit artifacts by CID from several public gateways in turn and caches them in memory",
            ],
            [
              "`/api/one-click/v0/quote`, `/v0/deposit/submit`, `/v0/status`",
              "POST, POST, GET",
              "Validates the request and forwards it to the 1Click API with `ONE_CLICK_JWT` as `X-API-Key`. After 1Click refuses a confidential quote, further confidential requests are refused locally for ten minutes",
            ],
            [
              "`/api/prices`",
              "GET",
              "A JSON map of token symbol to USD price from the 1Click token feed, cached for a minute",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "Point the router at them with relative paths:",
        },
        {
          type: "code",
          language: "ts",
          code: `createRouter({
  network: "mainnet",
  provider: window.ethereum,
  endpoints: {
    rpc: (chainId) => \`/api/rpc/\${chainId}\`,
    lifi: "/api/lifi",
    ipfs: "/api/ipfs",
    oneClick: "/api/one-click",
    prices: "/api/prices",
  },
});`,
        },
      ],
    },
    {
      id: "example-rpc-proxy",
      title: "Example: an RPC proxy",
      blocks: [
        {
          type: "paragraph",
          text: "A minimal RPC proxy validates the chain and the method before it forwards the body. Keep the allow-list as short as your routes allow.",
        },
        {
          type: "code",
          language: "ts",
          title: "app/api/rpc/[chain-id]/route.ts",
          code: `const UPSTREAMS: Record<string, string | undefined> = {
  "56": process.env.RPC_URL_56,
  "1": process.env.RPC_URL_1,
};

const ALLOWED = new Set(["eth_call", "eth_chainId", "eth_getBalance", "eth_getLogs", "eth_simulateV1"]);

export async function POST(request: Request, { params }: { params: Promise<{ "chain-id": string }> }) {
  const { "chain-id": chainId } = await params;
  const upstream = UPSTREAMS[chainId];
  if (!upstream) {
    return Response.json({ error: "Unsupported chain" }, { status: 404 });
  }
  const body: unknown = await request.json().catch(() => null);
  const calls = Array.isArray(body) ? body : [body];
  if (!calls.every((call) => ALLOWED.has(call?.method))) {
    return Response.json({ error: "Method not allowed" }, { status: 403 });
  }
  const response = await fetch(upstream, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  return new Response(response.body, { status: response.status, headers: { "Content-Type": "application/json" } });
}`,
        },
      ],
    },
  ],
};
