# Self-hosted proxies

Browser code must never hold `ONE_CLICK_JWT`, `LIFI_API_KEY` or private RPC URLs. Put thin route handlers on your server, add the secrets there and point `endpoints` at them. The Claire app ships the same set under `apps/web/src/app/api`.

## Environment

| Variable                            | Side   | Purpose                                                              |
| ----------------------------------- | ------ | -------------------------------------------------------------------- |
| `RPC_URL_56`                        | server | BNB Chain RPC; Privacy Pools needs an archive RPC with `eth_getLogs` |
| `RPC_URL_97`                        | server | BNB Chain testnet RPC (Zama cUSDC deployment)                        |
| `RPC_URL_1`, `RPC_URL_8453`         | server | Ethereum and Base RPCs                                               |
| `RPC_URL_84532`, `RPC_URL_11155111` | server | Base Sepolia and Sepolia RPCs                                        |
| `LIFI_API_KEY`                      | server | Higher LiFi limits for Privacy Pools swaps                           |
| `LIFI_INTEGRATOR`                   | server | LiFi integrator name (`claire` by default)                           |
| `ONE_CLICK_JWT`                     | server | 1Click partner key: lower fees, confidential quotes                  |
| `NEXT_PUBLIC_ANOMA_BACKEND_URL`     | public | AnomaPay backend (Heliax)                                            |
| `NEXT_PUBLIC_ANOMA_INDEXER_URL`     | public | AnomaPay indexer                                                     |
| `NEXT_PUBLIC_ANOMA_ENVIO_URL`       | public | AnomaPay Envio endpoint                                              |

An unset RPC variable should fall back to the chain's public RPC (`NETWORKS[network].chains[id].publicRpc`).

## Wiring

```ts
createRouter({
  network: "mainnet",
  provider: window.ethereum,
  endpoints: {
    rpc: (chainId) => `/api/rpc/${chainId}`,
    lifi: "/api/lifi",
    ipfs: "/api/ipfs",
    oneClick: "/api/one-click",
    prices: "/api/prices",
  },
});
```

Always set `prices` when `oneClick` points at a proxy; otherwise the router reads prices from `<oneClick>/v0/tokens`.

## RPC: `app/api/rpc/[chain-id]/route.ts`

```ts
import { findChainConfigById } from "@claire/router/networks";

const ALLOWED_METHODS = new Set([
  "eth_blockNumber",
  "eth_call",
  "eth_chainId",
  "eth_estimateGas",
  "eth_feeHistory",
  "eth_gasPrice",
  "eth_getBalance",
  "eth_getBlockByNumber",
  "eth_getCode",
  "eth_getLogs",
  "eth_getStorageAt",
  "eth_getTransactionByHash",
  "eth_getTransactionCount",
  "eth_getTransactionReceipt",
  "eth_maxPriorityFeePerGas",
  "eth_sendRawTransaction",
  "eth_simulateV1",
  "net_version",
]);

type RpcCall = { method?: unknown };

export async function POST(
  request: Request,
  { params }: { params: Promise<{ "chain-id": string }> },
) {
  const chainId = Number((await params)["chain-id"]);
  const upstream = process.env[`RPC_URL_${chainId}`] ?? findChainConfigById(chainId)?.publicRpc;
  if (!upstream) {
    return Response.json({ error: "Unsupported chain" }, { status: 404 });
  }
  const body: unknown = await request.json().catch(() => null);
  const calls = (Array.isArray(body) ? body : [body]) as RpcCall[];
  if (calls.length === 0 || calls.length > 50) {
    return Response.json({ error: "Invalid JSON-RPC body" }, { status: 400 });
  }
  if (
    !calls.every((call) => typeof call?.method === "string" && ALLOWED_METHODS.has(call.method))
  ) {
    return Response.json({ error: "Method not allowed" }, { status: 403 });
  }
  const response = await fetch(upstream, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  if (!response) {
    return Response.json({ error: "Upstream RPC unavailable" }, { status: 502 });
  }
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
}
```

## 1Click: `app/api/one-click/[...path]/route.ts`

```ts
const ONE_CLICK_URL = "https://1click.chaindefuser.com";
const ALLOWED_PATHS = new Set(["v0/quote", "v0/deposit/submit", "v0/status", "v0/tokens"]);

type Context = { params: Promise<{ path: string[] }> };

async function forward(request: Request, { params }: Context) {
  const path = (await params).path.join("/");
  if (!ALLOWED_PATHS.has(path)) {
    return Response.json({ message: "Not found" }, { status: 404 });
  }
  const target = `${ONE_CLICK_URL}/${path}${new URL(request.url).search}`;
  const response = await fetch(target, {
    method: request.method,
    headers: {
      "Content-Type": "application/json",
      ...(process.env.ONE_CLICK_JWT ? { "X-API-Key": process.env.ONE_CLICK_JWT } : {}),
    },
    body: request.method === "POST" ? await request.text() : undefined,
    cache: "no-store",
  }).catch(() => null);
  if (!response) {
    return Response.json({ message: "NEAR Intents is unreachable" }, { status: 502 });
  }
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
}

export const GET = forward;
export const POST = forward;
```

Errors must keep the 1Click shape `{ message }`; the router reads `message` for the unavailable reason. Validate the POST bodies with a schema in production (the Claire app uses zod schemas in `features/payments/schemas/one-click.ts`).

## LiFi: `app/api/lifi/[...path]/route.ts`

```ts
const LIFI_API_URL = "https://li.quest/v1";
const ALLOWED_ROOTS = new Set(["quote", "status", "tools", "tokens", "chains"]);
const INTEGRATOR = process.env.LIFI_INTEGRATOR ?? "claire";

type Context = { params: Promise<{ path: string[] }> };

async function forward(request: Request, { params }: Context) {
  const path = (await params).path;
  if (
    !ALLOWED_ROOTS.has(path[0] ?? "") ||
    path.some((segment) => !/^[A-Za-z0-9-]+$/.test(segment))
  ) {
    return Response.json({ error: "Path not allowed" }, { status: 404 });
  }
  const target = new URL(`${LIFI_API_URL}/${path.join("/")}`);
  new URL(request.url).searchParams.forEach((value, key) => {
    target.searchParams.set(key, key === "integrator" ? INTEGRATOR : value);
  });
  const headers = new Headers({ Accept: "application/json", "x-lifi-integrator": INTEGRATOR });
  if (process.env.LIFI_API_KEY) {
    headers.set("x-lifi-api-key", process.env.LIFI_API_KEY);
  }
  const body = request.method === "POST" ? await request.text() : undefined;
  if (body) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(target, {
    method: request.method,
    headers,
    body,
    cache: "no-store",
  });
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
}

export const GET = forward;
export const POST = forward;
```

## IPFS: `app/api/ipfs/[cid]/route.ts`

Public gateways often fail browser CORS for circuit artifacts. Serve them same-origin and try several gateways.

```ts
const GATEWAYS = [
  "https://gateway.pinata.cloud/ipfs",
  "https://w3s.link/ipfs",
  "https://ipfs.io/ipfs",
  "https://dweb.link/ipfs",
];
const CID_PATTERN = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{50,})$/;
const cache = new Map<string, ArrayBuffer>();

export async function GET(_request: Request, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  if (!CID_PATTERN.test(cid)) {
    return Response.json({ error: "Invalid CID" }, { status: 400 });
  }
  let artifact = cache.get(cid);
  for (const gateway of GATEWAYS) {
    if (artifact) {
      break;
    }
    const response = await fetch(`${gateway}/${cid}`, {
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    if (response?.ok) {
      artifact = await response.arrayBuffer();
      cache.set(cid, artifact);
    }
  }
  if (!artifact) {
    return Response.json({ error: "Artifact unavailable" }, { status: 502 });
  }
  return new Response(artifact, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
```

Bound the in-memory cache (the Claire app keeps 40 entries).

## Prices: `app/api/prices/route.ts`

The router expects `{ [symbol]: usdPrice }`.

```ts
const TOKENS_URL = "https://1click.chaindefuser.com/v0/tokens";
const SOURCES = [
  { symbol: "BNB", blockchain: "bsc" },
  { symbol: "USDT", blockchain: "bsc" },
  { symbol: "USDC", blockchain: "bsc" },
  { symbol: "ETH", blockchain: "eth" },
];

type Token = { symbol: string; blockchain: string; price: number };

let cached: { at: number; prices: Record<string, number> } | undefined;

export async function GET() {
  if (!cached || Date.now() - cached.at > 60_000) {
    const response = await fetch(TOKENS_URL, { cache: "no-store" }).catch(() => null);
    if (!response?.ok) {
      return cached
        ? Response.json(cached.prices)
        : Response.json({ error: "Prices unavailable" }, { status: 502 });
    }
    const tokens = (await response.json()) as Token[];
    const prices = Object.fromEntries(
      SOURCES.flatMap(({ symbol, blockchain }) => {
        const match = tokens.find(
          (token) => token.symbol === symbol && token.blockchain === blockchain,
        );
        return match && Number(match.price) > 0 ? [[symbol, Number(match.price)]] : [];
      }),
    );
    cached = { at: Date.now(), prices };
  }
  return Response.json(cached.prices, { headers: { "Cache-Control": "public, max-age=30" } });
}
```
