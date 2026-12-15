# Explorer API

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/explorer/introduction.md, https://docs.near-intents.org/api-reference/get-transactions.md, https://explorer.near-intents.org/api/v0/openapi.yaml

Read-only historical 1Click Swap transactions, mirroring https://explorer.near-intents.org/. For dashboards,
analytics and monitoring.

| Item       | Value                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| Base URL   | `https://explorer.near-intents.org/api/v0`                                                                |
| Auth       | **Required** on every request: `Authorization: Bearer <partner JWT>` (Partner Dashboard)                  |
| Rate limit | **1 request every 5 seconds** per partner id (from the JWT). Exceeding it returns `429 Too Many Requests` |
| Swagger UI | https://explorer.near-intents.org/api/docs                                                                |
| OpenAPI    | https://explorer.near-intents.org/api/v0/openapi.yaml                                                     |

## GET /api/v0/transactions

```bash
curl "https://explorer.near-intents.org/api/v0/transactions?numberOfTransactions=50&statuses=SUCCESS,REFUNDED" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

Query parameters (all optional):

| Param                                     | Notes                                                                                                                                                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `numberOfTransactions`                    | 1-1000, default 50                                                                                                                                                                                                                                                                                |
| `lastDepositAddress`                      | Cursor: `depositAddress` of the last tx of the previous page                                                                                                                                                                                                                                      |
| `lastDepositMemo`                         | Cursor: `depositMemo` of the last tx of the previous page                                                                                                                                                                                                                                         |
| `lastDepositAddressAndMemo`               | **Deprecated**, combined cursor                                                                                                                                                                                                                                                                   |
| `direction`                               | `next` (older, default) or `prev` (newer)                                                                                                                                                                                                                                                         |
| `search`                                  | Deposit address, recipient, sender or tx hash                                                                                                                                                                                                                                                     |
| `fromChainId` / `toChainId`               | Chain id or repeated params (OR, max 100): `near, eth, base, arb, btc, sol, ton, doge, xrp, zec, gnosis, bera, bsc, pol, tron, sui, op, hood, qtc, prl, miden, avax, cardano, stellar, aptos, ltc, monad, xlayer, starknet, bch, adi, plasma, scroll, aleo, movement, dash, abs, hypercore, fogo` |
| `fromTokenId` / `toTokenId`               | Token id(s), repeat for OR (max 1000). Overrides the chain filter                                                                                                                                                                                                                                 |
| `depositMemo`                             | Narrows a deposit-address search                                                                                                                                                                                                                                                                  |
| `referral`                                | Filter by referral                                                                                                                                                                                                                                                                                |
| `affiliate`                               | Filter by an affiliate stored in the fees                                                                                                                                                                                                                                                         |
| `statuses`                                | Comma-separated `FAILED, INCOMPLETE_DEPOSIT, PENDING_DEPOSIT, PROCESSING, REFUNDED, SUCCESS`. Default `FAILED, PROCESSING, REFUNDED, SUCCESS`                                                                                                                                                     |
| `showTestTxs`                             | Include test accounts / test referrals                                                                                                                                                                                                                                                            |
| `minUsdPrice` / `maxUsdPrice`             | Bound on both input and output USD amounts (min 0)                                                                                                                                                                                                                                                |
| `startTimestamp` / `endTimestamp`         | ISO 8601, non-inclusive                                                                                                                                                                                                                                                                           |
| `startTimestampUnix` / `endTimestampUnix` | Unix timestamp, non-inclusive                                                                                                                                                                                                                                                                     |

The swap-specific filters (`fromChainId`, `fromTokenId`, `toChainId`, `toTokenId`, `referral`, `affiliate`,
`minUsdPrice`, `maxUsdPrice`) exclude masking transactions. The docs do not define "masking transactions" further.

Response `200`: array of:

| Field                                                                    | Notes                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `originAsset`, `destinationAsset`                                        | Asset ids                                                                                                                                                                                                                                                                     |
| `depositAddress`, `depositMemo` (nullable)                               |                                                                                                                                                                                                                                                                               |
| `depositAddressAndMemo`                                                  | Deprecated, `<address>_<memo>`                                                                                                                                                                                                                                                |
| `recipient`, `refundTo`, `senders[]`                                     |                                                                                                                                                                                                                                                                               |
| `status`                                                                 | `SUCCESS, FAILED, INCOMPLETE_DEPOSIT, PENDING_DEPOSIT, PROCESSING, REFUNDED`                                                                                                                                                                                                  |
| `createdAt` (ISO), `createdAtTimestamp` (unix)                           |                                                                                                                                                                                                                                                                               |
| `intentHashes`                                                           | String, nullable                                                                                                                                                                                                                                                              |
| `referral`                                                               | Nullable                                                                                                                                                                                                                                                                      |
| `amountIn`, `amountOut`                                                  | Smallest units. They read **0 while the swap is in flight** (anti front-running)                                                                                                                                                                                              |
| `amountInFormatted`, `amountOutFormatted`, `amountInUsd`, `amountOutUsd` |                                                                                                                                                                                                                                                                               |
| `appFees`                                                                | `[{ recipient, fee }]`                                                                                                                                                                                                                                                        |
| `nearTxHashes`, `originChainTxHashes`, `destinationChainTxHashes`        | String arrays                                                                                                                                                                                                                                                                 |
| `refundReason`                                                           | Nullable. Known values: `AMOUNT_LESS_THAN_MIN_AMOUNT_OUT, AMOUNT_MORE_THAN_BALANCE, INTENT_SUBMIT_FAILED, PARTIAL_DEPOSIT, CIRCUIT_BREAKER_BLOCKED, FEE_ESTIMATION_FAILED, NO_LIQUIDITY, AMOUNT_LESS_THAN_MIN_WITHDRAWABLE, INSUFFICIENT_BALANCE, REFUND_ADD_FAILED, UNKNOWN` |
| `refundFee`, `refundFeeFormatted`                                        | Nullable                                                                                                                                                                                                                                                                      |
| `depositType`                                                            | `ORIGIN_CHAIN, INTENTS, CONFIDENTIAL_INTENTS`                                                                                                                                                                                                                                 |
| `recipientType`                                                          | `DESTINATION_CHAIN, INTENTS, CONFIDENTIAL_INTENTS`                                                                                                                                                                                                                            |
| `refundType`                                                             | `ORIGIN_CHAIN, INTENTS, CONFIDENTIAL_INTENTS`                                                                                                                                                                                                                                 |

Pagination: pass the last item's `depositAddress` / `depositMemo` as `lastDepositAddress` / `lastDepositMemo`.

## GET /api/v0/partner-any-quotes

Returns the ANY_INPUT quotes whose partner id matches the JWT, newest first, limited to the most recent 1000. It
takes no parameters.

Items: `destinationAsset`, `depositAddress`, `recipient`, `status` (same enum as above), `createdAt`, `referral`
(nullable), `refundTo`.

## Errors

`400`, `401`, `429` return `{ status: number, error: { code: string, message: string } }`.

## Pacing

```typescript
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function* allTransactions(jwt: string) {
  let cursor: { lastDepositAddress?: string; lastDepositMemo?: string } = {};
  for (;;) {
    const q = new URLSearchParams({ numberOfTransactions: "1000", ...cursor } as Record<
      string,
      string
    >);
    const res = await fetch(`https://explorer.near-intents.org/api/v0/transactions?${q}`, {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    if (res.status === 429) {
      await sleep(5000);
      continue;
    }
    const page: any[] = await res.json();
    yield* page;
    if (page.length < 1000) return;
    const last = page[page.length - 1];
    cursor = {
      lastDepositAddress: last.depositAddress,
      ...(last.depositMemo ? { lastDepositMemo: last.depositMemo } : {}),
    };
    await sleep(5000);
  }
}
```
