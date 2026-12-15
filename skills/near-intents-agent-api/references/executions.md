# Executions: swap, withdraw, transfer, shield, quotes, timelock, approval, recover

Source: https://docs.near-intents.org/integration/agent-api/executions.md, https://docs.near-intents.org/integration/agent-api/quickstart/execute-actions.md, https://docs.near-intents.org/integration/agent-api/concepts.md

An execution is an action the agent runs by itself under a grant. The owner does not sign it; the policy decides.

- Headers: `X-API-Key`, `X-Grant-Token` (or `X-Grant-Proof`), and `Idempotency-Key` on every execution and withdrawal preview. A swap quote or limit-order preview (`dry: true`) needs only the API key.
- Response: `202` with `status` and `correlation_id` (`op_…`). Follow with `GET /v1/status` until final.
- Retries: same key and same body. A new key is new work.

```typescript
import { createAgentApi } from "@near-intents-agent-api/sdk";

const api = createAgentApi({ apiKey: process.env.NEAR_INTENTS_AGENT_API_KEY! });
const assistant = api.forGrant(process.env.GRANT_TOKEN!);
const agentId = process.env.AGENT_ID!;

const swap = await assistant.swap(agentId, {
  origin_asset: "nep141:wrap.near",
  destination_asset: "nep141:usdt.tether-token.near",
  amount: "1000000000000000000000000",
});
const status = await api.getStatus(swap.correlation_id, { waitMs: 30_000 });
console.log(status.status, status.failure_code, swap.idempotencyKey);
```

## Actions

| Action             | Endpoint                                                                  | Policy must allow                              | Counts against USD budget      |
| ------------------ | ------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------ |
| Swap               | `POST /v1/agents/{agent_id}/swap`                                         | `swap`                                         | Yes, input amount              |
| Limit order        | `POST /v1/agents/{agent_id}/limit-orders`                                 | `limit_order`                                  | Yes, amount spent, when placed |
| Cancel limit order | `POST …/limit-orders/{order_id}/cancel`, `POST …/limit-orders/cancel-all` | Nothing; a grant is enough                     | No (charge not returned)       |
| Withdraw           | `POST /v1/agents/{agent_id}/withdraw`                                     | `withdraw` and the destination                 | Yes                            |
| Transfer           | `POST /v1/agents/{agent_id}/transfer`                                     | `transfer` and the destination                 | Yes                            |
| Shield             | `POST /v1/agents/{agent_id}/shield`                                       | `confidential: true`                           | No                             |
| Unshield           | `POST /v1/agents/{agent_id}/unshield`                                     | Always refused with `public_balance_exit_only` | No                             |
| Recover            | `POST /v1/agents/{agent_id}/recover`                                      | The original action                            | As the original                |

- `swap`, `limit_order`, `withdraw`, `transfer`, `shield`: grant + `Idempotency-Key`; respect timelock, schedule, `owner_approval`.
- `swap`, `limit_order`, `withdraw`, `transfer`: asset must be in policy `assets`; respect per-asset `limits` and `max_actions_per_hour`; run on the confidential balance by default and need `confidential: true`. No fallback to a public route.
- Amounts are atomic-unit strings and must be greater than zero (`validation_failed`). Assets are `asset_id` values from `GET /v1/tokens`.
- An invalid recipient address is refused with `invalid_address` (400) before the policy is read.

### Swap body

| Field               | Description                                                                                                                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `origin_asset`      | `asset_id` to sell                                                                                                                                                                                                |
| `destination_asset` | `asset_id` to buy; must differ from `origin_asset`                                                                                                                                                                |
| `amount`            | Exact input in atomic units of `origin_asset`                                                                                                                                                                     |
| `min_amount_out`    | Optional minimum output in atomic units of `destination_asset`, sent to the provider. The quote does not apply it. A swap reported below it ends `NEEDS_REVIEW` with `amount_out_below_minimum`, never `SUCCESS`. |
| `confidential`      | Optional, default `true`; `false` refused with `public_balance_exit_only`                                                                                                                                         |
| `dry`               | Optional; `true` returns a quote                                                                                                                                                                                  |
| `note`              | Optional private note                                                                                                                                                                                             |

### Exact output (OpenAPI)

The OpenAPI also accepts an exact-output form on `swap` and `withdraw`: send `amount_out` with `max_amount_in` instead of `amount` (and `min_amount_out`). The recipient gets `amount_out` exactly and unused input returns to the balance. The balance must hold all of `max_amount_in`, and limits, USD budget and action counts charge all of it, even the refunded part. The provider holds `min_amount_out` to a fresh quote's guaranteed `quote.min_amount_out` (not the estimate `quote.amount_out`) and refuses with `below_min_amount_out` (`meta.quoted_min_amount_out`), and refuses a `max_amount_in` below the fresh quote's `amount_in` with `above_max_amount_in` (`meta.quoted_amount_in`), before anything is signed. A dry run's quote is older: leave 0.5-1% room, more for a request a timelock or approval holds (it is quoted at release and fails for good on a miss). Without `min_amount_out` the floor is the fresh quote's own `min_amount_out`. A settled request carries the quote it ran with in `details.quote` and the input spent in `details.amount_in`. A public-balance withdrawal (`confidential: false`) to chain `near` takes `amount` alone and delivers it exactly; `amount_out` or `min_amount_out` there is `validation_failed`.

### Withdraw body

| Field          | Description                                                                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `asset`        | `asset_id` to send                                                                                                                                                                                                                                |
| `amount`       | Atomic units, > 0                                                                                                                                                                                                                                 |
| `chain`        | Any `blockchain` value `GET /v1/tokens` lists (`near`, `eth`, `base`, `sol`, `btc`, `tron`, ...). Delivers the same token symbol.                                                                                                                 |
| `recipient`    | Address on `chain`. Must match a policy destination exactly under `only`. A token to a NEAR account with no storage on its contract: `recipient_storage_unregistered` (409), previews included.                                                   |
| `memo`         | Listed as optional by the executions guide, but the OpenAPI withdraw body has no `memo` and states "No route carries a recipient memo, so the body takes no `memo` (`validation_failed`)". Treat the OpenAPI as authoritative and do not send it. |
| `reference`    | Optional label (e.g. order id), 1-128 printable ASCII without spaces. Shown to the payee in the receipt, never on chain.                                                                                                                          |
| `note`         | Optional, 1-500 characters on one line. Private to the account.                                                                                                                                                                                   |
| `confidential` | Optional, default `true`. `false` pays from the legacy public balance.                                                                                                                                                                            |
| `async`        | Optional, default `false`. Return once the bridge accepts; follow settlement with status.                                                                                                                                                         |
| `dry`          | Optional preview of received amount and fee                                                                                                                                                                                                       |

- NEAR is `nep141:wrap.near` (`near` and `native` are `unsupported_token`). Withdrawn to `chain: "near"` it always arrives as native NEAR; recipient need not register on `wrap.near`. No option to withdraw wNEAR to `chain: "near"`.
- A non-USDC asset withdrawn to `chain: "hypercore"` lands in HyperCore spot as that asset, not USDC perps margin (preview warns `asset_delivered_as_is`).

```typescript
const withdrawal = await assistant.withdraw(
  agentId,
  {
    asset: "nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near",
    amount: "5000000",
    chain: "base",
    recipient: "0x1111111111111111111111111111111111111111",
  },
  { idempotencyKey: "withdraw-user-123-1" },
);
```

### Transfer body

| Field          | Description                                                                                                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `asset`        | `asset_id`                                                                                                                                                                                                               |
| `amount`       | Atomic units, > 0                                                                                                                                                                                                        |
| `recipient`    | NEAR Intents account. A named account must exist on NEAR (else `invalid_address`, 400). Implicit ids (64 hex, or `0x` + 40 hex) need no account. NEAR RPC failure: retryable `near_rpc_unavailable` (503), nothing sent. |
| `confidential` | Optional, default `true`; `false` refused with `public_balance_exit_only`                                                                                                                                                |
| `reference`    | Optional, as for withdraw                                                                                                                                                                                                |
| `note`         | Optional, as for withdraw                                                                                                                                                                                                |

```typescript
const transfer = await assistant.transfer(
  agentId,
  { asset: "nep141:usdt.tether-token.near", amount: "1000000", recipient: "alice.near" },
  { idempotencyKey: "transfer-user-123-1" },
);
```

### Shield

`{ asset, amount }`. Moves legacy public balance to confidential. See `funding.md`.

### Confidential balance rule

`confidential` defaults to `true` everywhere. On `swap`, `limit_order`, `transfer` and deposit, `confidential: false` is refused with `public_balance_exit_only` (400, layer `request`, not retryable), live and `dry`, before any provider call, and even if the policy would refuse too. A missing or invalid grant is reported before it. `withdraw` with `confidential: false` is allowed (pays from the legacy public balance); a public withdrawal the policy forbids stays `policy_action_denied`. Work already recorded on the public balance still settles.

### What "confidential" means (OpenAPI)

The confidential balance and the transfers and swaps made from it live on `intents.far`, the NEAR Intents confidential deployment on FAR, a permissioned NEAR-protocol chain run by a small validator set with no public RPC. It is access control, not cryptography: FAR's operators and Defuse can read confidential state and grant others access, the 1Click solver layer sees each intent in plaintext, shielding and unshielding appear on the public chain, cross-chain deposits and withdrawals are public on their own chains and can be matched by amount and timing, and the agent has one confidential identity, its custody wallet.

### Receipts and notes

Settled transfers, withdrawals, swaps, limit orders and deposits get a receipt (transparency log leaf a payee can verify without an API key). Shield and native signing get none. `reference` (transfer, withdraw) appears in the receipt; `note` never leaves the account. See `tee-transparency-receipts.md`.

## Quote before you run (`dry: true`)

On `swap`, `limit-orders` and `withdraw`: returns `200` with a quote, runs nothing, charges and reserves no budget.

- Swap quote: API key only, no `Idempotency-Key`.
- Limit-order preview: API key only, no key, no provider call (the API prices it).
- Withdrawal preview: `X-Grant-Token`, `Idempotency-Key`, and a policy allowing the withdrawal to that destination. Same key returns the same preview for 60 seconds; then `withdraw_preview_expired`: preview again under a new key. Every preview reaching the provider counts toward the wallet's 1,000 custody operations per rolling 24 hours (`provider_limit_reached`). A preview the provider fails can be resent under the same key. SDK 0.5.2+ creates the key.

Response:

```json
{
  "dry": true,
  "type": "swap",
  "quote": {},
  "spend": {},
  "fee": null,
  "warnings": [],
  "owner_approval": false
}
```

| Field              | Description                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`             | `swap`, `limit_order` or `withdraw`                                                                                                                                                                                                                                                                                                                                                                                                   |
| `quote`            | Route quote, snake_case, atomic amounts. Use its amounts to set `min_amount_out`.                                                                                                                                                                                                                                                                                                                                                     |
| `spend.amount_usd` | What the USD budget would count; `null` if not counted or no usable price                                                                                                                                                                                                                                                                                                                                                             |
| `spend.budget`     | `daily`, `weekly`, `monthly`, each `{ limit_usd, spent_usd, remaining_usd, resets_at }` before this request; all `null` when uncapped                                                                                                                                                                                                                                                                                                 |
| `fee`              | `{ amount_usd, percent }` or `null`. Swap: input value vs quoted output value. Withdrawal on `near`: from `estimated_fee` when zero or in the withdrawn asset, else `amount` minus `quote.amount_out`. Other chains: `amount` minus `quote.amount_out` in the same-symbol asset. `null` for a public withdrawal to another chain, no `amount_out`, no single same-symbol asset, no fresh price, or delivery worth more than `amount`. |
| `warnings`         | `{ code, detail }` list. `high_fee` (route keeps more than 5%, only where `fee` is valued), `asset_delivered_as_is`, plus each rule the live request would fail                                                                                                                                                                                                                                                                       |
| `owner_approval`   | `true` when the live request would wait in `PENDING_APPROVAL` (accepted and held, counts against budget while waiting)                                                                                                                                                                                                                                                                                                                |

Rule warnings, checked in order (action switch and destination, `assets`, per-transaction limit, schedule at run time, USD budget, per-asset limits and `max_actions_per_hour`, balance): `policy_action_denied`, `policy_destination_denied`, `policy_asset_denied`, `policy_transaction_limit_exceeded`, `policy_schedule_denied` (with `available_at`), `spend_price_unavailable`, `spend_budget_exceeded`, `policy_limit_exceeded`, `policy_action_limit_exceeded`, `policy_usage_unavailable`, `insufficient_balance` (with `available_amount`). Limit-order previews also warn `amount_too_low` (order under 0.1 USD), `policy_price_deviation_exceeded`, `market_price_unavailable`, and `approval_backlog_full` can appear as a dry-run warning. The OpenAPI adds `provider_would_refuse` (withdrawal preview: the wallet provider's own dry run would refuse, reason in `detail`), `below_min_amount_out` and `above_max_amount_in` (the quote misses the floor or ceiling you sent).

Quotes are refused (not warned) for: `unsupported_token` or `invalid_address` (400, before any provider call), `recipient_storage_unregistered` (409, withdrawal preview), and archived, deleted or frozen accounts (`agent_archived`, `agent_deleted`, `wallet_frozen`, 409). Quote failures `provider_unavailable` (check `GET /v1/network`, wait for `one_click` `operational`) and `route_unavailable` (try another amount or pair under a new key) mean nothing was submitted.

A quote without a warning is a snapshot, not a guarantee: other work can use the budget first.

```typescript
const quote = await api.swap(agentId, {
  origin_asset: "nep141:wrap.near",
  destination_asset: "nep141:usdt.tether-token.near",
  amount: "1000000000000000000000000",
  dry: true,
});
if (quote.warnings.length > 0) console.log(quote.warnings);
```

## Check layers

| Layer                      | Refusal                                                                                                                  | Who fixes it                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Policy revision            | `policy_not_ready` (409)                                                                                                 | Wait until the latest revision is `APPLIED`                                      |
| Grant, action, destination | `agent_grant_required`, `policy_action_denied`, `policy_destination_denied`, `wallet_frozen`                             | Send a live grant; owner changes policy or unfreezes                             |
| Schedule                   | `policy_schedule_denied` with `meta.available_at`                                                                        | Resubmit at `available_at`, or owner changes schedule                            |
| Limit order price          | `policy_price_deviation_exceeded`, `market_price_unavailable`                                                            | Price closer to market, or owner widens `max_deviation_bps`                      |
| USD budget                 | `spend_budget_exceeded`, `spend_price_unavailable`                                                                       | Owner raises a cap, or wait for `resets_at`. Charged at the dispatch commitment. |
| Per-asset limits           | `policy_transaction_limit_exceeded`, `policy_limit_exceeded`, `policy_action_limit_exceeded`, `policy_usage_unavailable` | Owner raises the limit, or wait. Counted at the dispatch commitment.             |
| Wallet provider's policy   | `policy_denied`                                                                                                          | Owner changes the blocking rule; a larger budget never lifts it                  |
| Wallet                     | `wallet_busy`, `insufficient_balance`                                                                                    | Wait, or fund the agent                                                          |

- Refusals before admission leave nothing behind (incl. a run-now execution over budget or a limit: no operation, no `FAILED`, no charge). The same key refuses again while the cause lasts.
- Refusals recorded for an admitted action (`wallet_busy`, losing a concurrent race at dispatch, a timelocked execution released over budget or limit) are replayed under the same key. After fixing the cause, use a new key, unless `meta.retryable` (then the same key after `Retry-After`).

### Dispatch commitment

The single point of no return, right before the action is handed to the agent wallet; `dispatch_committed_at` in the status. The USD charge is decided in the same step. Before it, revoking a grant or API key stops the action. After it, nothing recalls it (except a resting limit order, which can be cancelled).

## Idempotency and concurrency

`Idempotency-Key`: 8-128 characters of `A-Za-z0-9._:-`, scoped to the grant. Never use a new key to retry something `UNCERTAIN` or dispatched. Lost response before saving `correlation_id`: `GET /v1/agents/{agent_id}/operations?idempotency_key=…` (see `status-and-errors.md`).

One money action per wallet at a time. A second one is refused with `wallet_busy` (409). Wait for the first to settle, then send the second with a new key (unless `meta.retryable`).

## Timelock and the queue

With `timelock_ms` > 0, every execution except deposits returns `QUEUED` at once:

```json
{
  "correlation_id": "op_…",
  "agent_id": "…",
  "type": "transfer",
  "status": "QUEUED",
  "failure_code": null,
  "dispatch_committed_at": null,
  "grant": { "id": "…", "label": "Support assistant" },
  "details": {
    "action": "…",
    "provider_status": "timelocked",
    "execute_after": "2026-10-07T18:00:00.000Z",
    "delay_ms": 3600000
  }
}
```

- `GET /v1/agents/{agent_id}/executions/scheduled` (`listScheduledExecutions(agentId, { cursor?, limit? })`): earliest release first, items `{ correlation_id, execute_after, state, action }`, `state` `waiting` or `dispatching`.
- Owner cancels a `waiting` execution with `execution_cancel` naming its `correlation_id`. Once `dispatching`: `execution_not_cancellable`.
- At release the API re-checks grant, API key and policy; any change fails it with `authorization_stale` (nothing sent). Schedule re-judged (`policy_schedule_denied`). Budget counted at dispatch; queued executions reserve nothing. A queued limit order's price is re-judged; a briefly unavailable price is retried later.

```typescript
const page = await api.listScheduledExecutions(agentId, { limit: 25 });
for (const item of page.data) console.log(item.correlation_id, item.execute_after, item.state);
```

## Owner approval

With `owner_approval: true`, every execution (not deposits) waits: status `PENDING_APPROVAL`, `details.approval_id`.

- `GET /v1/agents/{agent_id}/approvals`: `{ data, truncated }`, at most 100, may be up to 10 s old; over 20 s fails `provider_unavailable` (503). `listApprovals` returns the array without `truncated`. `truncated` is `true` only when the provider holds approvals the API did not create.
- At most 100 waiting requests per agent; next is `approval_backlog_full` (409).
- `GET /v1/agents/{agent_id}/approvals/{approval_id}`: show `request_type` and `request_data` to the owner. Each approval has `votes` `{ voter, verdict, voted_at }` and `expires_at`. After it: status `EXPIRED`, execution fails `expired` with `details.never_executed`, budget released. Lapsed authority: `authorization_stale`.

```typescript
const approvals = await api.listApprovals(agentId);
const vote = await api.generateIntent({
  type: "approval_vote",
  agent_id: agentId,
  approval_id: approvals[0]!.approval_id,
  verdict: "approve",
});
```

The vote is an owner intent (signature, no grant). See `owner-signing.md` for reject retries (`repeat_required`, `cancellation_observed`). Vote errors: `approval_signature_invalid` (401), `approval_not_allowed` (403), `approval_vote_unsupported` (409), `approval_already_voted` (409), `approval_closed` (409), `approval_not_found` (404), `approval_not_recorded`, `authorization_stale`.

## Recover an uncertain execution

Most `UNCERTAIN` executions need nothing: keep polling the same `correlation_id`. Never resend under a new key.

`POST /v1/agents/{agent_id}/recover` dispatches an `UNCERTAIN` execution once, only when the API can prove it never reached the wallet (no provider reference, no dispatch commitment). Send the same `Idempotency-Key`, the grant token (or a new proof for the same grant ID) that admitted it, the same API key, and the original body as `request` with its `type`.

```typescript
const recovered = await assistant.recover(
  agentId,
  {
    correlation_id: correlationId,
    request: {
      type: "swap",
      origin_asset: "nep141:wrap.near",
      destination_asset: "nep141:usdt.tether-token.near",
      amount: "1000000000000000000000000",
    },
  },
  { idempotencyKey: "swap-user-123-1" },
);
```

| Code                             | Status | Meaning                                                                                                      |
| -------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------ |
| `operation_not_recoverable`      | 409    | Not `UNCERTAIN`, already reached the wallet, sent by another API key, admitted without a grant, or a deposit |
| `operation_recovery_unavailable` | 409    | Another recovery is running. Wait and check status.                                                          |
| `idempotency_conflict`           | 409    | `request` is not the original body, or the key differs                                                       |

Recovery re-runs the checks (revoked grant or changed policy refuses). Limit orders recover with `type: "limit_order"`. Not recoverable: deposits, native NEAR transfer or call, deletions (they wait for the sweep that fails them after an hour).
