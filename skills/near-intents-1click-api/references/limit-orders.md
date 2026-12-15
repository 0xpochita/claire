# Limit Orders (/v0/orders)

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/orders.md, https://docs.near-intents.org/api-reference/order/create-an-order.md, https://docs.near-intents.org/api-reference/order/list-orders.md, https://docs.near-intents.org/api-reference/order/get-an-order.md, https://docs.near-intents.org/api-reference/order/cancel-an-order.md, https://1click.chaindefuser.com/docs/v0/openapi.yaml

Limit orders rest a swap at a user-set price. They run as **confidential** 1Click swaps (`confidentiality` is
required and cannot be `public`). They are not near.com Perpetuals, and they are separate from Agent API limit
orders (see the `near-intents-agent-api` skill).

## Auth

Send the partner JWT as `X-API-Key`. If the user is signed in, also send their User-Session as
`Authorization: Bearer`. Use the **same identity** on create, get, list and cancel, otherwise you get
`order-not-found`.

## Pricing model

- `quantity`: base asset amount in smallest units. On a SELL it is the input. On a BUY it is the output.
- `price`: positive human-unit string, quote units per 1 base (`"5"` = 5 USDC per NEAR).
- Quote-side amount = `quantity × price × 10^quoteDecimals / 10^baseDecimals`, rounded up to a whole smallest unit.

|                     | `SELL`                                   | `BUY`                                        |
| ------------------- | ---------------------------------------- | -------------------------------------------- |
| `quantity`          | 1 NEAR (`10^24`)                         | 1 NEAR (`10^24`)                             |
| You deposit         | 1 NEAR                                   | 5 USDC (`5 × 10^6`)                          |
| You receive         | 5 USDC                                   | 1 NEAR                                       |
| `swapView.swapType` | `EXACT_INPUT` (send `swapView.amountIn`) | `EXACT_OUTPUT` (send `swapView.maxAmountIn`) |

Take `assetId` and `decimals` from `GET /v0/tokens`.

## POST /v0/orders

```typescript
const created = await fetch("https://1click.chaindefuser.com/v0/orders", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-API-Key": "YOUR_JWT_TOKEN" },
  body: JSON.stringify({
    data: {
      type: "orders",
      attributes: {
        orderType: "LIMIT",
        baseAsset: "nep141:wrap.near",
        quoteAsset: "nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omft.near",
        quantity: "1000000000000000000000000",
        side: "SELL",
        price: "5",
        depositType: "ORIGIN_CHAIN",
        refundTo: "your-account.near",
        refundType: "ORIGIN_CHAIN",
        recipient: "0xYourEvmAddress",
        recipientType: "DESTINATION_CHAIN",
        confidentiality: "basic",
      },
    },
  }),
});
const order = await created.json();
const orderId = order.data.id;
const { depositAddress, depositMemo, swapView } = order.data.attributes;
```

### Create attributes (LimitOrderCreateRequest)

| Field                         | Req | Notes                                                                                                              |
| ----------------------------- | --- | ------------------------------------------------------------------------------------------------------------------ |
| `orderType`                   | yes | `LIMIT`                                                                                                            |
| `baseAsset`                   | yes | Asset id                                                                                                           |
| `quoteAsset`                  | yes | Asset id pricing the base                                                                                          |
| `quantity`                    | yes | Base amount, smallest units                                                                                        |
| `side`                        | yes | `SELL` (spends base) or `BUY` (spends quote)                                                                       |
| `price`                       | yes | Human-unit decimal string, e.g. `"100"` or `"0.5"`                                                                 |
| `depositType`                 | yes | `ORIGIN_CHAIN` returns a chain address. `INTENTS` and `CONFIDENTIAL_INTENTS` use generate-intent and submit-intent |
| `refundTo` / `refundType`     | yes | `ORIGIN_CHAIN`, `INTENTS`, `CONFIDENTIAL_INTENTS`                                                                  |
| `recipient` / `recipientType` | yes | `DESTINATION_CHAIN`, `INTENTS`, `CONFIDENTIAL_INTENTS`                                                             |
| `confidentiality`             | yes | `basic` or `advanced`. `public` gives `validation-failed`                                                          |
| `deadline`                    | no  | ISO date-time. Default 7 days from creation                                                                        |
| `depositMode`                 | no  | `SIMPLE` (default) or `MEMO`                                                                                       |
| `timeInForce`                 | no  | `GTC` (default and only value)                                                                                     |
| `appFees`                     | no  | `[{ recipient, fee }]`, included in the submitted limit price and deducted from input                              |

Success `201`: `{ data: { type: "orders", id, attributes, links: { self } }, meta: { correlationId, timestamp } }`.
Treat `id` as opaque.

Funding: send `swapView.amountIn` (SELL) or `swapView.maxAmountIn` (BUY) to `depositAddress`, with `depositMemo` if
present. You can optionally call `POST /v0/deposit/submit`. Once the order is in flight, extra deposits are not
applied. They come back separately from the unfilled refund.

### From an Intents balance

Set `depositType`, `refundType` and `recipientType` to `INTENTS` or `CONFIDENTIAL_INTENTS` (e.g. with a user
`Authorization: Bearer USER_ACCESS_TOKEN`). Then generate an intent against the order's `depositAddress`
(`X-API-Key`), have the user sign it, and submit it (`X-API-Key`). Each generate call covers the remaining unfunded
amount. See `signed-intent-execution.md`.

## Order attributes (LimitOrderAttributes)

| Field                                                          | Notes                                                                                                                                                                       |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orderType`                                                    | `LIMIT`                                                                                                                                                                     |
| `depositAddress`, `depositMemo?`, `depositMode`, `depositType` | Funding details                                                                                                                                                             |
| `fillStatus`                                                   | See below. Does not show whether payout funds arrived                                                                                                                       |
| `payoutStatus`                                                 | `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`, `FAILED`                                                                                                                         |
| `isPayoutStatusFinal`                                          | `true` when `payoutStatus` is `COMPLETED` or `FAILED`                                                                                                                       |
| `payouts`                                                      | `{ withdrawal, allWithdrawals[], refund }`                                                                                                                                  |
| `depositedAmount`, `depositedAmountFormatted`                  | Cumulative deposit (base asset for SELL, quote asset for BUY)                                                                                                               |
| `baseAsset`, `quoteAsset`, `quantity`, `side`, `price`         | As submitted                                                                                                                                                                |
| `swapView`                                                     | `EXACT_INPUT`: `{ swapType, originAsset, destinationAsset, amountIn, minAmountOut }`. `EXACT_OUTPUT`: `{ swapType, originAsset, destinationAsset, maxAmountIn, amountOut }` |
| `appFees`                                                      | Fee recipients                                                                                                                                                              |
| `recipient`, `recipientType`, `refundTo`, `refundType`         | As submitted                                                                                                                                                                |
| `estimatedWithdrawFee`, `estimatedWithdrawFeeFormatted`        | Estimate for one withdrawal (destination units). Actual may differ                                                                                                          |
| `estimatedRefundFee`, `estimatedRefundFeeFormatted`            | Estimate in input units. Actual may differ                                                                                                                                  |
| `confidentiality`, `timeInForce`, `deadline`, `createdAt`      |                                                                                                                                                                             |
| `partialFills`                                                 | `[{ id, amountIn (gross input), amountOut (net output), createdAt, updatedAt }]`. Successful fills only                                                                     |

Payout legs (discriminator `status`): `{ status: "IN_PROGRESS" }`, `{ status: "COMPLETED", txHash }`
(destination-chain hash), `{ status: "FAILED", reason? }` (terminal, not retried, `reason` not populated yet).
`withdrawal` is the latest successful withdrawal, or the current one if none succeeded. `allWithdrawals` lists all
successful withdrawals, oldest first. `refund` is the main refund, or `null`.

### fillStatus

| Value              | Meaning                                       |
| ------------------ | --------------------------------------------- |
| `AWAITING_DEPOSIT` | Waiting for the deposit                       |
| `OPEN`             | Funded, resting                               |
| `PARTIALLY_FILLED` | Some quantity filled, rest still working      |
| `FILLED`           | Fully matched                                 |
| `PENDING_CANCEL`   | Cancel requested. A last slice can still fill |
| `CANCELED`         | Canceled                                      |
| `EXPIRED`          | Deadline passed                               |
| `UNTRIGGERED`      | Reserved for future order types               |

## GET /v0/orders/{orderId}

Poll until `isPayoutStatusFinal` is `true`, at which point filled output has been withdrawn and the unfilled
remainder refunded.

```bash
curl "https://1click.chaindefuser.com/v0/orders/ORDER_ID" -H "X-API-Key: YOUR_JWT_TOKEN"
```

## POST /v0/orders/{orderId}/cancel

```bash
curl -X POST "https://1click.chaindefuser.com/v0/orders/ORDER_ID/cancel" -H "X-API-Key: YOUR_JWT_TOKEN"
```

Returns `201`. Cancellation is asynchronous: matching stops, filled output is still withdrawn, and the unfilled
remainder is refunded. A last slice can still fill, so the order may end `FILLED` instead of `CANCELED`.

## GET /v0/orders

Newest first. Query: `filter[fillStatus]` (repeat the param for several values), `filter[isPayoutStatusFinal]`
(boolean), `page[size]` (1-50, default 50), `page[after]` (cursor). Response `{ data[], links: { next }, meta: { correlationId, timestamp, nextCursor? } }`.
`links.next` is `null` on the last page.

```bash
curl "https://1click.chaindefuser.com/v0/orders?filter[isPayoutStatusFinal]=false&page[size]=20" \
  -H "X-API-Key: YOUR_JWT_TOKEN"
```

## Errors

`{ errors: [{ status, code, title, detail?, source?: { pointer } }], meta: { correlationId, timestamp } }`, with one
entry per failed field. Branch on `code`, never on `title`/`detail`. Treat unknown codes as the HTTP status alone.
Include `meta.correlationId` when you report a problem.

| Situation                                                        | `code`                                              |
| ---------------------------------------------------------------- | --------------------------------------------------- |
| `confidentiality` was `public`, or a field was invalid           | `validation-failed`                                 |
| Amount below the USD minimum, or create/cancel could not proceed | `order-rejected`                                    |
| Unknown order, or a different key created it                     | `order-not-found`                                   |
| Too many requests                                                | `rate-limit-exceeded`                               |
| Malformed request (create, 400)                                  | `malformed-request`                                 |
| Request rejected (create, 400)                                   | `request-rejected`                                  |
| Authentication required (401)                                    | `authentication-required`                           |
| Client generated id (create, 403)                                | `client-generated-id`                               |
| Resource type mismatch (create, 409)                             | `resource-type-mismatch`                            |
| Server                                                           | `internal-error` (500), `service-unavailable` (503) |

Fees: 1Click platform fees apply as for other flows. Optional `appFees` are deducted from input.
