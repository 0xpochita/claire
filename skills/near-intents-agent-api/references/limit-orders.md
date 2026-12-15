# Limit orders (Agent API)

Source: https://docs.near-intents.org/integration/agent-api/limit-orders.md, https://docs.near-intents.org/integration/agent-api/executions.md, https://docs.near-intents.org/integration/agent-api/policies-and-limits.md

A limit order rests at a price the agent picks, on the agent's confidential NEAR Intents balance, until it fills, is cancelled or reaches its deadline. These are not the 1Click Swap API's limit orders (see the `near-intents-1click-api` skill); Agent API orders are placed under the owner's policy from the agent's own balance.

- Place: `POST /v1/agents/{agent_id}/limit-orders` with `X-API-Key`, `X-Grant-Token`, `Idempotency-Key`. `202` with `correlation_id` (`op_…`).
- `SUCCESS` means funded and resting, not filled. `details.order_id` names it.
- Policy: `limit_order` in `actions`, `confidential: true`; `limit_order.max_deviation_bps` (0-300, default 100) bounds the price. `destinations` does not apply.
- Cancel needs a grant only; works while frozen or after the policy drops `limit_order`; unfilled part refunded; USD budget charge not returned.
- Preview (`dry: true`) needs only the API key.
- SDK 0.8.1+: `placeLimitOrder`, `listLimitOrders`, `getLimitOrder`, `cancelLimitOrder`, `cancelAllLimitOrders`. Types `LimitOrderRequest`, `LimitOrderView`, `LimitOrderPage`, `CancelLimitOrderResult`, `CancelAllLimitOrdersResult`, `StatusResponseOf<"limit_order">`.

## Place an order

| Field          | Description                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| `base_asset`   | `asset_id` bought or sold                                                                                     |
| `quote_asset`  | `asset_id` the price is stated in; must differ from `base_asset`                                              |
| `side`         | `sell` spends `base_asset`, receives `quote_asset`. `buy` the reverse.                                        |
| `quantity`     | Amount of `base_asset` in atomic units: what a sell spends, what a buy receives on full fill. > 0.            |
| `price`        | Quote units per one whole base unit, decimal string such as `"5.2"`. No exponent, sign or leading zeros; > 0. |
| `deadline`     | Optional RFC 3339 time in the future, at most 7 days ahead. Default and max 7 days.                           |
| `confidential` | Optional, default `true`. `false` refused with `public_balance_exit_only`.                                    |
| `dry`          | Optional preview                                                                                              |
| `note`         | Optional private note                                                                                         |

Funding at placement: a sell spends `quantity` of base, full fill delivers `quantity` x `price` of quote. A buy spends the quote that `quantity` costs at `price`, rounded up, and delivers `quantity` of base. Selling 1 wNEAR (24 decimals) at `"5.2"` USDT (6 decimals) spends `1000000000000000000000000` and delivers up to `5200000` USDT.

```typescript
const placed = await assistant.placeLimitOrder(
  agentId,
  {
    base_asset: "nep141:wrap.near",
    quote_asset: "nep141:usdt.tether-token.near",
    side: "sell",
    quantity: "1000000000000000000000000",
    price: "5.2",
  },
  { idempotencyKey: "order-user-123-1" },
);

const status = await api.getStatus(placed.correlation_id, { waitMs: 30_000 });
console.log(status.status, status.type === "limit_order" ? status.details?.order_id : null);
```

- Status `details.request` echoes the admitted request: `side`, `quantity`, `price`, `deadline`, `confidential`, plus `origin_asset` and `amount` (what it spends) and `destination_asset` (what it receives).
- Same key and body return the same operation; a replay is not re-judged. Timelock holds it `QUEUED`; `owner_approval` holds it `PENDING_APPROVAL`. `UNCERTAIN`: keep polling or `recover` with `type: "limit_order"` and the original body.

### Minimum

At least 0.1 USD, measured on what it spends. Smaller: `amount_too_low` (400, `source.pointer` `/quantity`) before anything is recorded. For a sell `meta.min_amount` is the smallest worthy `quantity`; a buy names none. If the spent asset has no fresh price, this check is skipped. A route minimum from the provider is `amount_too_low` with 409.

## Price bound

Market price = base USD price / quote USD price (same prices as `GET /v1/tokens`).

- Sell: at most `max_deviation_bps` below market. Buy: at most that far above. Better prices never limited.
- Outside: `policy_price_deviation_exceeded` (403, `source.pointer` `/price`; `detail` states the market price).
- No fresh USD price (within 10 minutes) for base or quote: `market_price_unavailable` (503, pointer `/base_asset` or `/quote_asset`). Not retryable with the same key; resend once both are priced.
- Neither refusal records or charges anything. Judged at placement and again when a timelock or approval releases it; at timelock release a briefly missing price is retried later.

## Preview

```typescript
const preview = await api.placeLimitOrder(agentId, {
  base_asset: "nep141:wrap.near",
  quote_asset: "nep141:usdt.tether-token.near",
  side: "sell",
  quantity: "1000000000000000000000000",
  price: "5.2",
  dry: true,
});
console.log(preview.quote, preview.spend, preview.warnings);
```

No grant, no key, no provider call (not a custody operation). Response is a quote with `type: "limit_order"`; `quote` is `{ side, spend_asset, spend_amount, receive_asset, min_amount_out, note }` (least a full fill delivers, before 1Click's fee). `warnings` lists account-rule codes plus `amount_too_low`, `policy_price_deviation_exceeded`, `market_price_unavailable`. Archived, deleted or frozen agents get none.

## Follow an order

`GET /v1/agents/{agent_id}/limit-orders/{order_id}` reads live from 1Click in 1Click's snake_case fields (unknown fields pass through):

| Field                                                                | Description                                                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `order_id`, `side`, `base_asset`, `quote_asset`, `quantity`, `price` | Order as 1Click holds it                                                                                |
| `fill_status`                                                        | `awaiting_deposit`, `open`, `partially_filled`, `filled`, `canceled`, `expired` or another 1Click state |
| `partial_fills`                                                      | Fills so far                                                                                            |
| `payout_status`, `payouts`                                           | Paid out or refunded                                                                                    |
| `is_payout_status_final`                                             | `true` once nothing more can be paid or refunded. Wait for it before treating balances as settled.      |
| `deposited_amount`, `deadline`, `created_at`, `transfer_intent_hash` | Funding and timing                                                                                      |
| `app_fees`                                                           | 1Click's fee (currently 20 basis points)                                                                |

`GET /v1/agents/{agent_id}/limit-orders`: newest first, `{ "data": [ … ] }`; `open=true` for resting orders; `limit` (1-100) and `offset`, no cursor or `next_cursor` (raise `offset` until a page is empty). The list does not refresh status; read one order for live state. Unknown id: `limit_order_not_found` (404). Reads need only the API key and count toward no quota.

```typescript
const open = await api.listLimitOrders(agentId, { open: true, limit: 50 });
for (const order of open.data) console.log(order.order_id, order.fill_status);
const live = await api.getLimitOrder(agentId, orderId);
console.log(live.fill_status, live.partial_fills, live.is_payout_status_final);
```

## Cancel

`POST /v1/agents/{agent_id}/limit-orders/{order_id}/cancel` and `POST /v1/agents/{agent_id}/limit-orders/cancel-all`: grant required, no `Idempotency-Key`.

- No timelock, schedule or approval; spends no budget. Works while frozen or after `limit_order` is removed. Only archived or deleted agents refuse it.
- The placement's USD charge is not returned; a refund does not credit the budget.
- Judged against a live grant and API key when sent. If the grant is revoked meanwhile, the revocation lists it in `committed_cancellations`.
- Single cancel answers the order as the provider reports it (all fields optional) or `{}`.
- `cancel-all` cancels up to 50 per call and answers `{ known, cancelled, failed, remaining, complete }`; repeat until `complete` is `true`.
- A cancel is one custody operation: `wallet_busy` (409) or `provider_limit_reached` (429) possible. Refund has landed once `is_payout_status_final` is `true`.

```typescript
await assistant.cancelLimitOrder(agentId, orderId);
let round = await assistant.cancelAllLimitOrders(agentId);
while (!round.complete) round = await assistant.cancelAllLimitOrders(agentId);
```

## Policy and budget

| Rule                                        | For a limit order                                                                                          |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `actions`                                   | Must include `limit_order`                                                                                 |
| `assets`, `limits`, `max_actions_per_hour`  | Spent asset allowed and limits hold; each placement counts once at the spent amount; cancel counts nothing |
| USD budget                                  | Charged at placement value at the dispatch commitment; cancel does not return it                           |
| `timelock_ms`, `schedule`, `owner_approval` | Apply to placement, never to cancel                                                                        |
| `destinations`                              | Do not apply; proceeds and refunds return to the agent's balance                                           |
| `limit_order.max_deviation_bps`             | Price bound                                                                                                |

Changing only `max_deviation_bps` is off-chain; adding or removing `limit_order` in `actions` is on-chain. Orders fund from and return to the confidential balance; an order already resting on the public balance keeps running (status, fills, cancel work).

## Freeze and delete

The provider (OutLayer) leaves resting orders running when an agent is frozen or its policy drops `limit_order`, so the API cancels them in both cases (best effort, retried, never blocks). `agent_delete` is refused with `limit_orders_open` (409) while any order is not payout-final (`preview.deletion.open_limit_orders`). Freeze, wait for payouts, resubmit. Checked before `deletion_assets_remaining`.

## Quotas

Placements and cancels count toward the wallet's 1,000 custody operations per rolling 24 hours. Previews, quotes and reads do not.

## Errors

| Code                                                                                         | HTTP     | Meaning                                                         |
| -------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| `policy_action_denied`                                                                       | 403      | Policy does not allow `limit_order` or `confidential`           |
| `policy_price_deviation_exceeded`                                                            | 403      | Price outside the bound                                         |
| `market_price_unavailable`                                                                   | 503      | No fresh USD price for base or quote                            |
| `amount_too_low`                                                                             | 400, 409 | Under 0.1 USD (400) or below route minimum (409)                |
| `spend_budget_exceeded`, `spend_price_unavailable`                                           | 403, 503 | USD budget or price                                             |
| `policy_limit_exceeded`, `policy_action_limit_exceeded`, `policy_transaction_limit_exceeded` | 403      | Per-asset limit or `max_actions_per_hour`                       |
| `unsupported_token`, `validation_failed`                                                     | 400      | Unlisted asset, equal assets, bad `deadline`, malformed `price` |
| `insufficient_balance`                                                                       | 400, 409 | Balance holds less than the order spends                        |
| `limit_order_not_found`                                                                      | 404      | No such order for this agent                                    |
| `limit_orders_open`                                                                          | 409      | `agent_delete` while an order is not payout-final               |
| `agent_grant_required`, `wallet_frozen`, `wallet_busy`                                       | 403, 409 | Grant, unfrozen agent (to place), idle wallet                   |
