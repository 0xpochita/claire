---
name: near-intents-1click-api
description: Integrates the NEAR Intents 1Click Swap REST API (https://1click.chaindefuser.com) for cross-chain swaps. Covers GET /v0/tokens, POST /v0/quote (dry vs real, EXACT_INPUT, EXACT_OUTPUT, FLEX_INPUT, ANY_INPUT), depositAddress, POST /v0/deposit/submit, GET /v0/status, refunds, deadlines, appFees, partner JWT / X-API-Key, generate-intent / submit-intent, confidential swaps, limit orders (/v0/orders), reusable deposit addresses, Earn, Hyperliquid, the Explorer API and @defuse-protocol/one-click-sdk-typescript. Use when building swaps on 1Click.
---

# NEAR Intents 1Click Swap API

1Click is a REST API that turns "swap X of asset A on chain 1 into asset B on chain 2" into a quote with a
quote-specific **deposit address**. The user sends funds to that address (or signs an intent if funds are already
inside NEAR Intents), 1Click gets prices from Market Makers, settles on NEAR Intents and delivers the output. 1Click
does not take custody. There is **no testnet**: test with small amounts on mainnet.

By using the API you agree to the 1Click Terms of Service (https://docs.near-intents.org/security-compliance/terms-of-service.md).

## Core facts

| Item                | Value                                                                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base URL            | `https://1click.chaindefuser.com` (all paths under `/v0`)                                                                                                                                               |
| OpenAPI             | `https://1click.chaindefuser.com/docs/v0/openapi.yaml` (spec version 0.1.10)                                                                                                                            |
| Explorer API        | `https://explorer.near-intents.org/api/v0` (JWT required, 1 request / 5 s per partner)                                                                                                                  |
| Partner auth        | Partner JWT from `https://partners.near-intents.org/` sent as `X-API-Key: <jwt>` (recommended) or `Authorization: Bearer <jwt>` (legacy, also accepted)                                                 |
| No partner auth     | Allowed for quotes, but adds **25 bps** on every non-`ANY_INPUT` quote                                                                                                                                  |
| End-user auth       | `User-Session` token from `POST /v0/auth/authenticate` (wallet signs an empty intent), sent as `Authorization: Bearer <accessToken>`; needed for `/v0/account/*`, reusable addresses, user-owned orders |
| Amounts             | Integer strings in smallest units (`"1000000"` = 1 USDC). `"0.01"` is invalid                                                                                                                           |
| `slippageTolerance` | Basis points (`100` = 1%)                                                                                                                                                                               |
| Asset ids           | From `GET /v0/tokens`, e.g. `nep141:wrap.near`, `nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near`                                                                                       |
| SDKs                | TypeScript `@defuse-protocol/one-click-sdk-typescript`, Go `github.com/defuse-protocol/one-click-sdk-go`, Rust `one-click-sdk-rs`                                                                       |

## Mental model

1. **Tokens**: `GET /v0/tokens` gives `assetId`, `decimals`, `blockchain`, `symbol`, `price`.
2. **Quote**: `POST /v0/quote`. `dry: true` previews pricing and validates input, with no `depositAddress`,
   `timeWhenInactive` or `deadline` in the response. `dry: false` creates a live quote with a `depositAddress`
   (plus `depositMemo` on memo chains like Stellar).
3. **Deposit**, which depends on `depositType`:
   - `ORIGIN_CHAIN`: transfer `quote.amountIn` of `originAsset` to `quote.depositAddress` on the origin chain. Include the memo if one is given.
   - `INTENTS` / `CONFIDENTIAL_INTENTS`: funds already in NEAR Intents. Call `POST /v0/generate-intent`, have the user sign it, then call `POST /v0/submit-intent`. `CONFIDENTIAL_INTENTS` supports only this path.
4. **Notify (optional)**: `POST /v0/deposit/submit` with `{ txHash, depositAddress }` makes 1Click detect the deposit sooner.
5. **Track**: poll `GET /v0/status?depositAddress=...&depositMemo=...` until `SUCCESS`, `REFUNDED` or `FAILED`.

## Minimal TypeScript flow (ORIGIN_CHAIN, EXACT_INPUT)

```typescript
const BASE = "https://1click.chaindefuser.com";
const headers = { "Content-Type": "application/json", "X-API-Key": process.env.ONECLICK_JWT! };

declare function sendFromUserWallet(to: string, amount: string, memo?: string): Promise<string>;

type Status =
  | "PENDING_DEPOSIT"
  | "KNOWN_DEPOSIT_TX"
  | "PROCESSING"
  | "INCOMPLETE_DEPOSIT"
  | "SUCCESS"
  | "REFUNDED"
  | "FAILED";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

const tokens =
  await call<Array<{ assetId: string; decimals: number; symbol: string; blockchain: string }>>(
    "/v0/tokens",
  );

const request = {
  swapType: "EXACT_INPUT",
  slippageTolerance: 100,
  originAsset: "nep141:wrap.near",
  depositType: "ORIGIN_CHAIN",
  destinationAsset: "nep141:arb-0x912ce59144191c1204e64559fe8253a0e49e6548.omft.near",
  amount: "100000000000000000000000",
  recipient: "0xYourArbitrumAddress",
  recipientType: "DESTINATION_CHAIN",
  refundTo: "your-account.near",
  refundType: "ORIGIN_CHAIN",
  deadline: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
};

const preview = await call<any>("/v0/quote", {
  method: "POST",
  body: JSON.stringify({ ...request, dry: true }),
});
console.log(
  "expected out",
  preview.quote.amountOutFormatted,
  "min out",
  preview.quote.minAmountOut,
);

const live = await call<any>("/v0/quote", {
  method: "POST",
  body: JSON.stringify({ ...request, dry: false }),
});
const { depositAddress, depositMemo, amountIn } = live.quote;

const txHash = await sendFromUserWallet(depositAddress, amountIn, depositMemo);

await call("/v0/deposit/submit", {
  method: "POST",
  body: JSON.stringify({ txHash, depositAddress, memo: depositMemo }),
});

const terminal: Status[] = ["SUCCESS", "REFUNDED", "FAILED"];
let status: Status = "PENDING_DEPOSIT";
while (!terminal.includes(status)) {
  await new Promise((r) => setTimeout(r, 5000));
  const q = new URLSearchParams({ depositAddress, ...(depositMemo ? { depositMemo } : {}) });
  const s = await call<{ status: Status; swapDetails: any }>(`/v0/status?${q}`);
  status = s.status;
}
```

`sendFromUserWallet` is your chain-specific transfer (wallet SDK, ethers, near-api-js, etc.). 1Click does not sign
or send the origin-chain deposit for you.

## Swap types (summary)

| `swapType`     | `amount` means                     | Deposit handling                                                                                           |
| -------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `EXACT_INPUT`  | Exact input                        | Below `amountIn` is refunded by `deadline`. Above `amountIn`, the swap proceeds and the excess is refunded |
| `EXACT_OUTPUT` | Exact output                       | Send `amountIn` (includes slippage buffer). Below `minAmountIn` is refunded. Excess is refunded            |
| `FLEX_INPUT`   | Approximate input                  | Any deposit at or above `minAmountIn` swaps (no upper cap). Not supported with `CONFIDENTIAL_INTENTS`      |
| `ANY_INPUT`    | `"0"`, `originAsset: "1cs_v1:any"` | Authorized partners only. Accumulates any token, sweeps at $1,000, no refunds, runs indefinitely           |

Details: `references/swap-types.md`.

## Status lifecycle

`PENDING_DEPOSIT` → `KNOWN_DEPOSIT_TX` → `PROCESSING` → `SUCCESS` | `REFUNDED` | `FAILED`.
`INCOMPLETE_DEPOSIT` means the deposit was below the required amount. Under-deposits are refunded by the
`deadline`. Terminal states are `SUCCESS`, `REFUNDED` and `FAILED`. `swapDetails` carries tx hashes, actual amounts,
`refundedAmount` and `refundReason`. See `references/status-and-lifecycle.md`.

## Deadlines and refunds

- `deadline` (request, ISO 8601, required) is when the refund starts if the swap has not completed. It must exceed
  deposit confirmation time (Bitcoin can need about one hour). The docs' examples use now + 3 minutes for fast chains.
- Response `quote.deadline` is when the deposit address becomes inactive ("funds may be lost"). `timeWhenInactive`
  is when the address goes cold and processing slows down. Never deposit after the deadline.
- Refunds go to `refundTo` per `refundType` (`ORIGIN_CHAIN`, `INTENTS`, `CONFIDENTIAL_INTENTS`). `quote.refundFee`
  estimates the refund cost in origin-asset units.
- `ANY_INPUT` never refunds (failed sweeps retry every 5 minutes). Its `deadline` is checked only at creation.

## Fees

- Authenticated partner, no `appFees`: 1Click charges **20 bps** (**1 bp** when both assets are USDC, USDT or DAI
  from the stablecoin list, or for same-asset multichain routes).
- Authenticated partner with `appFees`: the fee is split 50/50, but 1Click's half has a 20 bps minimum (1 bp on
  stablecoin and same-asset routes), so any `fee` under 40 is charged as your half plus 20.
- No API key: you keep your full `fee` and 1Click adds **25 bps** on top.
- Combined total cannot exceed **500 bps**. `fee` must be an integer. Fees are taken from the input token.
- `insured: true` adds **2 bps**. `withdrawFee` is already deducted from `amountOut`.
- Public `ANY_INPUT` quotes cannot contain `appFees`.
  Details: `references/fee-config.md`.

## Critical gotchas

- Always send the exact `amountIn` from the live quote, to the exact `depositAddress`, with `depositMemo` when present.
  Missing memos on memo chains break the deposit.
- `dry: true` returns no `depositAddress`. Never deposit based on a dry quote.
- `depositType` is never `DESTINATION_CHAIN`. That value is only valid for `recipientType`.
- Save the full quote response including `signature` and `timestamp` for dispute resolution, and verify it with
  `verifyQuoteSignature()` (SDK 0.1.24 or later).
- Chain-to-chain quotes under each chain's minimum are rejected. See https://docs.near-intents.org/resources/swap-limits.md.
- `customRecipientMsg` is "highly experimental". Funds are lost with non-NEP-141 tokens, insufficient
  `storage_deposit`, or a recipient without `ft_on_transfer`.
- Hyperliquid has a flat 0.2 USDC deposit fee and a 0.5 USDC minimum. `usdSend` needs `amountIn` + 1 USDC.
- `confidentiality: "basic" | "advanced"` hides only the settlement. Origin deposits and destination payouts stay public and linkable.
- Allow up to about 15 minutes for cross-chain processing before you escalate.
- `generate-intent` / `submit-intent` use partner auth (`X-API-Key`), not the user's session. The user's
  authorization is the wallet signature in `signedData`.

## Sibling skills

- `near-intents`: protocol overview, chain/asset support, fees across products.
- `near-intents-verifier-contract`: `intents.near`, MultiPayload signing standards, nonces, account abstraction.
- `near-intents-agent-api`: AI-agent wallets and their separate limit orders.
- `near-intents-market-makers`: solver / Message Bus side, which provides 1Click liquidity.
- `near-intents-devkit`: `@defuse-protocol/intents-sdk` and other tooling, such as the intent builder used for user auth.

## References

| File                                          | Read when                                                                                                      |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `references/endpoints.md`                     | You need the method, path, auth, params, response or errors of any 1Click endpoint                             |
| `references/quote-request.md`                 | Building a `POST /v0/quote` body or reading every quote response field                                         |
| `references/swap-types.md`                    | Choosing between EXACT_INPUT, EXACT_OUTPUT, FLEX_INPUT and ANY_INPUT, and handling over/under-deposits         |
| `references/status-and-lifecycle.md`          | Polling status, interpreting `swapDetails`, refunds, deadlines, troubleshooting                                |
| `references/signed-intent-execution.md`       | Funds are already in Intents / Confidential Intents (`generate-intent` → sign → `submit-intent`)               |
| `references/confidential-swaps.md`            | `confidentiality`, `CONFIDENTIAL_INTENTS`, User-Session auth, `/v0/account/balances` and `/v0/account/history` |
| `references/limit-orders.md`                  | Creating, polling, listing or cancelling limit orders (`/v0/orders`)                                           |
| `references/reusable-deposit-addresses.md`    | Giving a user permanent per-chain deposit addresses (`1cs_v1:original`)                                        |
| `references/earn.md`                          | Routing users into yield vaults (receipt tokens)                                                               |
| `references/hyperliquid.md`                   | Sending USDC to or from Hyperliquid perps                                                                      |
| `references/fee-config.md`                    | `appFees`, fee split math, fee aggregation via ANY_INPUT, stablecoin 1 bp asset list                           |
| `references/authentication-and-signatures.md` | Partner JWT / API key headers and verifying quote signatures                                                   |
| `references/sdk.md`                           | Using the TypeScript, Go or Rust SDK                                                                           |
| `references/explorer-api.md`                  | Historical transaction data and partner ANY_INPUT quotes from the Explorer API                                 |
| `references/going-live.md`                    | Production checklist and troubleshooting                                                                       |
