# API reference

Source: `packages/router/src/types.ts` and `packages/router/src/router.ts` in https://github.com/0xpochita/claire.

## Exports

```ts
import {
  createRouter,
  ROUTES,
  NETWORKS,
  NETWORK_NAMES,
  NATIVE_TOKEN,
  getTokenConfig,
  switchChain,
  type Router,
  type RouterOptions,
  type RouterEndpoints,
  type AnomaPayOptions,
  type QuoteRequest,
  type RouteQuote,
  type RouteInfo,
  type RouteId,
  type ExecutionStep,
  type ExecuteOptions,
  type SendOptions,
  type PrivacyReceipt,
  type PaymentKind,
  type Hidden,
  type Fetch,
} from "@claire/router";
```

Subpath exports: `@claire/router/networks` (network config without the adapters) and `@claire/router/prices`.

## createRouter

```ts
type RouterOptions = {
  network: "testnet" | "mainnet";
  provider?: EIP1193Provider;
  fetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  simulate?: boolean;
  endpoints?: RouterEndpoints;
  anomaPay?: { backendUrl?: string; indexerUrl?: string; envioUrl?: string };
};

type RouterEndpoints = {
  rpc?: (chainId: number) => string;
  lifi?: string;
  ipfs?: string;
  oneClick?: string;
  prices?: string;
};
```

| Option     | Default            | Notes                                                                               |
| ---------- | ------------------ | ----------------------------------------------------------------------------------- |
| `network`  | required           | Selects `NETWORKS[network]`                                                         |
| `provider` | none               | EIP-1193 wallet. Required to execute; throws `No browser wallet found` when missing |
| `fetch`    | `globalThis.fetch` | Used for every HTTP call the router makes, including viem RPC transport             |
| `simulate` | `false`            | Dry run mode for `send` and `execute`                                               |
| `anomaPay` | none               | Without `backendUrl` AnomaPay is unavailable                                        |

| Endpoint   | Default                                     | Paths the router appends                                                                            |
| ---------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `rpc`      | chain public RPC from `NETWORKS`            | none, JSON-RPC POST to the returned URL                                                             |
| `lifi`     | `https://li.quest/v1`                       | `/quote?…` and LiFi SDK paths                                                                       |
| `ipfs`     | `https://gateway.pinata.cloud/ipfs`         | `/<cid>`                                                                                            |
| `oneClick` | `https://1click.chaindefuser.com`           | `/v0/quote`, `/v0/deposit/submit`, `/v0/status`, and `/v0/tokens` for prices when `prices` is unset |
| `prices`   | unset, falls back to `<oneClick>/v0/tokens` | none; must return `{ [symbol]: usdPrice }`                                                          |

Trailing slashes on base URLs are trimmed. Prices are cached per router for 60 s.

## router.quote

```ts
type QuoteRequest = {
  kind: "send" | "swap" | "shield" | "unshield" | "yield";
  chain: "ethereum" | "bnb" | "base" | "arc";
  token: "USDC" | "USDT" | "ETH" | "BNB";
  outputToken?: "USDC" | "USDT" | "ETH" | "BNB";
  amount: bigint;
  recipient?: string;
  account?: `0x${string}`;
  signal?: AbortSignal;
};

type RouteQuote = {
  id: string;
  route: RouteInfo;
  status: "ready" | "unavailable";
  reason?: string;
  receive: bigint;
  receiveToken: TokenSymbol;
  receiveDecimals: number;
  feeUsd: number;
  etaSeconds: { min: number; max: number };
  score: number;
  best: boolean;
  expiresAt: number;
};
```

- The result has one entry per route: ready quotes sorted by `score` descending (the first has `best: true`), then unavailable quotes with `reason`, `receive: 0n`, `score: 0`, `expiresAt: 0`.
- `recipient` is trimmed; an empty string counts as unset. Swaps and unshields default the recipient to `account` on routes that support it.
- `signal` aborts every pending route quote. Each route also has its own timeout (8 s default, 20 s for Privacy Pools and Hinkal) that yields `reason: "Quote timed out"`.

## router.send and router.execute

```ts
type ExecuteOptions = { account: `0x${string}`; signal?: AbortSignal };
type SendOptions = ExecuteOptions & { onStep?: (step: ExecutionStep) => void };

type ExecutionStep = {
  id: "approve" | "sign" | "prove" | "relay" | "confirm";
  label: string;
};

type PrivacyReceipt = {
  route: RouteId;
  kind: PaymentKind;
  chain: ChainId;
  token: TokenSymbol;
  amount: bigint;
  txHash: `0x${string}`;
  simulated: boolean;
  hides: Hidden[];
  leaks: string[];
  trust: string[];
  checks: string[];
  createdAt: string;
};
```

- `send` iterates `execute` and calls `onStep` for every yielded step, then resolves with the receipt.
- `execute` is an async generator. `for await` discards the return value; use `next()` until `done` to get the receipt.
- Quotes are matched by object identity in a `WeakMap`. A quote from another router, or any copy, throws `Quote was not issued by this router`. An unavailable quote throws its `reason`.
- Receipt `hides`, `leaks` and `trust` are copied from the route metadata. `checks` is filled only in simulation. `createdAt` is an ISO 8601 string.

## Simulation

With `simulate: true`, adapters run their `simulate` path: balance reads, `eth_simulateV1` via viem `simulateCalls` for approvals, deposits and transfers, live relayer fee and swap quotes, 1Click dry quotes, recipient validation and, for Privacy Pools, a real deposit proof with a throwaway key. Step labels start with `Simulating:`. The receipt has `simulated: true`, a locally derived placeholder `txHash` and `checks`. Nothing is broadcast, no fund-moving signature is requested and nothing is submitted to a relayer, solver or prover.

## Route metadata

```ts
type RouteInfo = {
  id: "privacy-pools" | "anomapay" | "zama" | "hinkal" | "near";
  name: string;
  hides: ("sender" | "receiver" | "amount" | "balance")[];
  leaks: string[];
  trust: string[];
};
```
