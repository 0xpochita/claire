---
name: claire-router
description: Integrates the Claire private payments router (@claire/router), one SDK that quotes Privacy Pools, Hinkal, NEAR Intents, AnomaPay and Zama in parallel, ranks them by privacy, speed and cost, executes the chosen route and returns a privacy receipt (hides, leaks, trust, txHash, simulated). Covers createRouter options (network, provider, fetch, simulate, endpoints, anomaPay), router.quote, router.send, router.execute, ROUTES, NETWORKS, simulation with eth_simulateV1, the Nym mix-fetch transport and self-hosted Next.js proxies for RPC, LiFi, IPFS, 1Click and prices. Use when adding private sends, shields, unshields, swaps or yield to a dApp with Claire.
---

Hosted app: https://claire-bnb.vercel.app · Docs: https://claire-bnb.vercel.app/docs · Agent docs: https://claire-bnb.vercel.app/llms-full.txt

# Claire router

Claire is a private payments router for EVM chains. One call to `router.quote` asks every privacy route for terms at once; every answer has the same shape (what arrives, fee, ETA, what is hidden, what stays public, who is trusted). `router.send` executes the chosen quote and returns a `PrivacyReceipt`. All HTTP goes through one injectable `fetch`, so the Nym mixnet can hide the user's IP.

Core rule: **choose the route at entry, never hop between pools.** Never write code that withdraws from one route and deposits into another; the public withdrawal and deposit can be matched by amount and timing.

Claire is unaudited. Use fresh wallets and small amounts.

## Install

`@claire/router` is a workspace package in https://github.com/0xpochita/claire (`packages/router`). It is not on npm yet; the npm release is coming. Inside the monorepo:

```bash
pnpm add @claire/router --workspace
```

Next.js apps must add it to `transpilePackages` because the package ships TypeScript source:

```ts
const nextConfig = { transpilePackages: ["@claire/router"] };
```

## API at a glance

```ts
import { createRouter, NETWORKS, ROUTES } from "@claire/router";

const router = createRouter({
  network: "mainnet",
  provider: window.ethereum,
  fetch: mixFetch,
  simulate: false,
  endpoints: {
    rpc: (chainId) => `/api/rpc/${chainId}`,
    lifi: "/api/lifi",
    ipfs: "/api/ipfs",
    oneClick: "/api/one-click",
    prices: "/api/prices",
  },
  anomaPay: { backendUrl, indexerUrl, envioUrl },
});

const quotes = await router.quote({
  kind: "send",
  chain: "bnb",
  token: "USDT",
  amount: 25_000000000000000000n,
  recipient: "0x…",
  account: "0x…",
});

const [best] = quotes;
if (best?.status !== "ready") throw new Error(best?.reason ?? "No route");

const receipt = await router.send(best, { account, onStep: (step) => render(step.label) });
```

| Member                           | Returns                                         | Notes                                                                               |
| -------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| `createRouter(options)`          | `Router`                                        | Create once, reuse. Only `network` is required                                      |
| `router.quote(request)`          | `Promise<RouteQuote[]>`                         | One entry per route: ready quotes by score (first is `best`), then unavailable ones |
| `router.send(quote, options)`    | `Promise<PrivacyReceipt>`                       | `options`: `{ account, onStep?, signal? }`                                          |
| `router.execute(quote, options)` | `AsyncGenerator<ExecutionStep, PrivacyReceipt>` | `options`: `{ account, signal? }`; receipt is the generator's return value          |
| `router.routes` / `ROUTES`       | `RouteInfo[]`                                   | `{ id, name, hides, leaks, trust }`                                                 |
| `NETWORKS`                       | `Record<"testnet" \| "mainnet", NetworkConfig>` | Chains, public RPCs, token addresses and decimals, deployments                      |

Full types and option tables: [references/api.md](references/api.md).

## Routes

| Route (`id`)                    | Kinds                                       | Chain / tokens                                              | Hides                    | Public                                | Trust                           |
| ------------------------------- | ------------------------------------------- | ----------------------------------------------------------- | ------------------------ | ------------------------------------- | ------------------------------- |
| Privacy Pools (`privacy-pools`) | shield, send, unshield, swap, yield         | BNB Chain; BNB pool, USDT yield (ppUSDT, Aave)              | sender, receiver, amount | Deposit into the pool                 | ASP approval                    |
| Hinkal (`hinkal`)               | shield, send, unshield, swap                | BNB Chain mainnet; USDT, USDC, BNB                          | sender, receiver, amount | Deposit into the pool                 | Proving enclave                 |
| NEAR Intents (`near`)           | send, swap                                  | BNB Chain mainnet; BNB, USDT, USDC                          | sender, receiver, amount | Origin deposit and destination payout | Permissioned private shard      |
| AnomaPay (`anomapay`)           | shield, send, unshield, swap (USDC to USDT) | BNB Chain; USDC, USDT; needs Heliax credentials             | sender, receiver, amount | Deposit into the pool                 | Prover backend builds the proof |
| Zama (`zama`)                   | shield, send, unshield                      | chain `bnb`, USDC wrapped as cUSDC (BSC testnet deployment) | amount, balance          | Sender and receiver addresses         | none                            |

Fees, ETAs, step labels and caveats per route: [references/routes.md](references/routes.md).

## Ranking

Quotes run in parallel; each route has a timeout (8 s, 20 s for Privacy Pools and Hinkal) and answers `Quote timed out` when it misses it.

```
privacy = max(0, hides.length / 4 - trust.length * 0.1)
speed   = 1 - min(etaSeconds.max / 3600, 1)
cost    = 1 - min(feeBps / 50, 1)          feeBps = feeUsd / inputUsd * 10000
score   = privacy * 0.5 + speed * 0.2 + cost * 0.2 + 0.1
```

Every quote expires 60 s after it is issued (`expiresAt`, ms). Re-quote after that.

## Integrate into a dApp

1. **Proxies first.** Add server route handlers for `/api/rpc/[chain-id]`, `/api/lifi/[...path]`, `/api/ipfs/[cid]`, `/api/one-click/[...path]` and `/api/prices`; keep `RPC_URL_*`, `LIFI_API_KEY`, `LIFI_INTEGRATOR` and `ONE_CLICK_JWT` server side. Copy the handlers from [references/proxies.md](references/proxies.md).
2. **One router.** Create it in a client module with `network`, `provider`, `endpoints` pointing at the proxies, `anomaPay` when you have credentials, and `fetch` set to a mix-fetch wrapper (see below).
3. **Quote form.** Collect kind, chain, token, optional output token, amount (parse with the token decimals from `NETWORKS`), recipient and the connected `account`. Debounce and pass an `AbortSignal` so edits cancel stale quotes.
4. **Quote list.** Render every quote: ready ones with `receive` (format with `receiveDecimals`), `feeUsd`, `etaSeconds`, `route.hides`, `route.leaks`, `route.trust`, and a badge on `best`; unavailable ones with `reason`. Let the user pick any ready quote.
5. **Simulate.** Offer a dry run with a second router created with `simulate: true`; show `receipt.checks`. Simulated receipts have a placeholder `txHash` that must never be linked to an explorer.
6. **Send.** Call `router.send(quote, { account, onStep })` with the exact quote object from the same router, refreshing the quote if `expiresAt` has passed. Drive a progress list from `step.id` and `step.label`.
7. **Receipt.** Show `route`, `hides`, `leaks`, `trust`, `txHash` and `simulated`. Store receipts locally only; never send them to analytics or a backend.

## Nym transport

```ts
import { mixFetch, setupMixTunnel } from "@nymproject/mix-fetch";

await setupMixTunnel();

export async function privateFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(
    input instanceof Request ? input.url : input.toString(),
    window.location.origin,
  );
  return url.protocol === "https:" ? mixFetch(url.toString(), init) : fetch(url, init);
}
```

Pass `fetch: privateFetch`. The mixnet carries HTTPS to absolute URLs only, so relative proxy paths must be resolved first. Wallet broadcasts and the internal connections of the Privacy Pools, Hinkal and Zama SDKs do not use this `fetch`.

## Gotchas

- `router.send` only accepts quote objects issued by the same router instance; copies fail with `Quote was not issued by this router`. Unavailable quotes reject with their `reason`.
- Amounts are `bigint` base units. USDT and USDC have 18 decimals on BNB Chain and 6 on Ethereum and Base.
- Privacy Pools on BNB Chain needs an archive RPC with `eth_getLogs`; the public BNB RPC does not serve it. Set `RPC_URL_56`.
- Public IPFS gateways block browser requests for Privacy Pools circuit artifacts; route `ipfs` through the proxy.
- NEAR Intents needs `account` (refund address). Confidential quotes need `ONE_CLICK_JWT` and a 1Click user session; otherwise the route falls back to a public quote for ten minutes and the settle step reads `Settling on NEAR Intents`.
- AnomaPay answers `Backend access pending` without `anomaPay.backendUrl`, and `Indexer access pending` for non-shield kinds without `indexerUrl`.
- If you set `oneClick` to a proxy, also set `prices`: the default price feed is `<oneClick>/v0/tokens`.
- Simulation never sends a transaction, never requests a fund-moving signature and never submits to a relayer, solver or prover. The RPC must support `eth_simulateV1`.

## References

| File                                                           | Read when                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [references/api.md](references/api.md)                         | Exact types for options, endpoints, QuoteRequest, RouteQuote, ExecutionStep, PrivacyReceipt |
| [references/routes.md](references/routes.md)                   | Per route kinds, tokens, fees, ETAs, step labels, simulation coverage and caveats           |
| [references/proxies.md](references/proxies.md)                 | Next.js route handlers for RPC, LiFi, IPFS, 1Click and prices, env vars, wiring `endpoints` |
| [references/troubleshooting.md](references/troubleshooting.md) | Unavailable reasons and runtime errors with their fixes                                     |

The human docs live at `/docs` in the Claire app, with `/llms.txt` and `/llms-full.txt` for agents.
