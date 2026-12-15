# Status, idempotency, retries and every error code

Source: https://docs.near-intents.org/integration/agent-api/status-and-errors.md, https://docs.near-intents.org/api-reference/status/get-the-status-of-an-intent-or-execution.md, https://docs.near-intents.org/api-reference/status/list-an-agents-intents-and-executions-newest-first.md, https://docs.near-intents.org/api-reference/status/find-the-executions-an-idempotency-key-admitted.md, OpenAPI `https://api.agentsonintents.com/openapi.json`

## Check a status

`GET /v1/status` (API key) for any `correlation_id`: `intent_…` (owner intents) or `op_…` (executions, deposits, native).

| Query            | Description                                                                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `correlation_id` | Required                                                                                                                                              |
| `wait_ms`        | 0-30000, default 0. Returns early when final, `PENDING_SIGNATURE` or `NEEDS_REVIEW`.                                                                  |
| `refresh`        | `true` re-observes the provider after a review (and can repair a historical failed execution's budget charge when the provider proves no funds moved) |

Each check reconciles with chain and provider state. At most 10 concurrent `wait_ms` waits per API key; extra ones answer at once. Unknown id: `operation_not_found` (404).

```typescript
const final = new Set(["SUCCESS", "REFUNDED", "FAILED"]);

async function waitForFinal(correlationId: string) {
  for (;;) {
    const status = await api.getStatus(correlationId, { waitMs: 30_000 });
    if (final.has(status.status)) return status;
    if (status.status === "NEEDS_REVIEW" || status.status === "PENDING_SIGNATURE") return status;
  }
}
```

### Status values

| Status              | Meaning                                                                                                                                                                       | Final |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `PENDING_SIGNATURE` | Owner intent waits for the owner's signature                                                                                                                                  | No    |
| `QUEUED`            | Waiting for the timelock                                                                                                                                                      | No    |
| `PENDING_APPROVAL`  | Waiting for the owner's vote                                                                                                                                                  | No    |
| `PENDING_DEPOSIT`   | Deposit address waiting for funds (deposits only)                                                                                                                             | No    |
| `PROCESSING`        | In progress. A withdrawal's or swap's bridge leg waiting on 1Click reads this; so does a provider `success` whose settlement is still pending, until the settlement deadline. | No    |
| `UNCERTAIN`         | Outcome not yet proven. Keep polling the same `correlation_id`.                                                                                                               | No    |
| `NEEDS_REVIEW`      | Automatic settlement stopped                                                                                                                                                  | No    |
| `SUCCESS`           | Done, with evidence (intent hash, destination-chain tx, or matching executed NEAR tx for native). For `limit_order`: funded and resting, not filled.                          | Yes   |
| `REFUNDED`          | Route refunded the input                                                                                                                                                      | Yes   |
| `FAILED`            | Provably never executed, or failed with a recorded reason (`failure_code`)                                                                                                    | Yes   |

Owner intents move through `PENDING_SIGNATURE`, `PROCESSING`, `SUCCESS`, `FAILED`. An unsigned intent expires; generate a new one.

### Status fields

| Field                        | Description                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `correlation_id`, `agent_id` | Ids                                                                                                                                                                                                                                                                                                                                                     |
| `type`                       | `agent_create`, `policy_update`, `agent_freeze`, `agent_unfreeze`, `grant_issue`, `grant_revoke`, `execution_cancel`, `agent_archive`, `agent_restore`, `agent_delete`, `approval_vote`, `payout_authorize` (OpenAPI), `swap`, `limit_order`, `withdraw`, `transfer`, `shield`, `unshield`, `deposit`, `native`. Narrow on it before reading `details`. |
| `status`                     | Above                                                                                                                                                                                                                                                                                                                                                   |
| `failure_code`               | Set for `FAILED`, `REFUNDED`, `UNCERTAIN`, `NEEDS_REVIEW`; for a refusal it is the error code                                                                                                                                                                                                                                                           |
| `created_at`, `updated_at`   | ISO 8601                                                                                                                                                                                                                                                                                                                                                |
| `dispatch_committed_at`      | When the API committed to sending to the wallet; `null` before and for owner intents                                                                                                                                                                                                                                                                    |
| `grant`                      | `{ id, label }`; `null` for owner intents and deposit addresses                                                                                                                                                                                                                                                                                         |
| `details`                    | Type-specific                                                                                                                                                                                                                                                                                                                                           |

Execution `details` (present only when applicable): `action`, `request` (admitted terms: `origin_asset`, `destination_asset`, `asset`, `amount`, `min_amount_out`, `chain`, `recipient`, `memo`, `confidential`, and for limit orders `side`, `quantity`, `price`, `deadline`), `near_account_id`, `provider_status`, `provider_request_id`, `intent_hash`, `tx_hash`, `destination_tx_hash`, `amount_out` (only at `SUCCESS`, or `REFUNDED` after a partial fill), `expected_amount_out`, `min_amount_out`, `execute_after`, `delay_ms`, `approval_id`, `order_id`, deposit fields (`deposit_address`, `memo`, `min_amount`, `expires_at`, `refund_to`, `refund_tx_hash`, `deposit_seen_at`), `available_amount`, `failure_reason`, `reason` (on `NEEDS_REVIEW`), `never_executed`/`never_submitted`, `policy_record` (`agent_delete`). OpenAPI also documents `details.quote` and `details.amount_in` on a settled exact-output swap or withdrawal.

Owner intent `details`:

| Type                                              | Details                                                                                                                                                                                                                                      |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent_create`                                    | `revision`, `policy_hash`, `transaction_hash`, `agent_id`, and (OpenAPI) `grant` (`{ grant_id, label, credential_type }` or `null`) and `grant_install` (`installed`, `refused:grant_credential_reused`, `refused:grant_expired`, or `null`) |
| `policy_update`, `agent_freeze`, `agent_unfreeze` | `revision`, `policy_hash`, `transaction_hash` (`null` for off-chain changes)                                                                                                                                                                 |
| `grant_issue`                                     | `grant` (GrantView)                                                                                                                                                                                                                          |
| `grant_revoke`                                    | `grant_id`, `committed_correlation_ids`, `committed_cancellations`, `committed_truncated`                                                                                                                                                    |
| `execution_cancel`                                | `cancelled_correlation_id`                                                                                                                                                                                                                   |
| `agent_archive`, `agent_restore`                  | `archived`                                                                                                                                                                                                                                   |
| `approval_vote`                                   | `approval_id`, `verdict`, `repeat_required`, `confirmation?`                                                                                                                                                                                 |
| `payout_authorize` (OpenAPI)                      | `valid_until`, `signed_correlation_id`, `message`, `proof`                                                                                                                                                                                   |

`native` details: `method`, `chain`, `account_id`, `target`, `amount`, `method_name`, `primary_type`, `domain`, `message_json`, `request_sha256`, `signature` (always `null`), `tx_hash`, `provider_request_id`, `provider_status`, `failure_reason`.

## History

`GET /v1/agents/{agent_id}/history?limit=&cursor=&include_unpaid=` (`api.getHistory`): newest first, `{ data: StatusResponse[], next_cursor }`. `limit` 1-100 (default 25). Bad cursor: `invalid_cursor` (400). Unpaid deposit addresses are omitted unless `include_unpaid=true`. Entries are shown as stored (not reconciled): track one item with `GET /v1/status`.

## Find an operation by its Idempotency-Key

`GET /v1/agents/{agent_id}/operations?idempotency_key=<key>` (`api.lookupOperations`, SDK 0.9.3+): a read, sends nothing, no grant. Returns `{ data, retired }`.

- `data`: retained operations the key admitted, newest first, as history entries; `details.request` carries admitted terms when recorded.
- `retired`: correlation ids whose detail was removed after retention (90 days after last update by default); the key stays spent.
- Keys are scoped to the grant; all grants (incl. revoked or expired) and the grant-free scope are searched.
- Does not cover dry previews (no operation), owner intents (read by `intent_…`), native signing calls (no key; use history), or keys you did not keep.
- Empty `data` and `retired` prove nothing. Only a replay with the same key and body under the original grant settles it; a replacement grant can admit a second operation.

## Idempotency rules

- Required on every execution, deposit and `/recover` (`idempotency_key_required`, 400). Optional on `generate-intent`. 8-128 characters of `A-Za-z0-9._:-`.
- Same key + same body returns the first result with the same `correlation_id`. Same key + different body: `idempotency_conflict` (409).
- Scoped to the grant.
- Recorded refusals are replayed (e.g. `wallet_busy` as an admitted action's outcome returns the same `FAILED`; never carries `meta.retryable`). Send the work again under a new key once the cause is gone.
- Budget and limit refusals of a run-now execution are not recorded (`policy_transaction_limit_exceeded`, `spend_budget_exceeded`, `spend_price_unavailable`, `policy_limit_exceeded`, `policy_action_limit_exceeded`, `policy_usage_unavailable`, and limit-order `policy_price_deviation_exceeded`, `market_price_unavailable`): no operation, no charge; the same key is re-judged each time.
- A new key is new work. Never use one to retry `UNCERTAIN`, `PROCESSING` or dispatched work.

## When the result is unknown

`UNCERTAIN`: the API sent, or may have sent, the action. Most settle on their own.

- A refusal never hides an `UNCERTAIN` action: if the request may have reached the wallet, the answer is `202` with `UNCERTAIN`.
- Keep polling the same `correlation_id`.
- `failure_code: settlement_overdue`: provider still reports in progress after the settlement deadline (for deposits counted from `details.deposit_seen_at`). Keep polling.
- Lost response: read the saved `correlation_id`, or look the key up, or replay same key and body.
- `POST …/recover` only for an `UNCERTAIN` execution with no provider reference and no dispatch commitment. Native NEAR transfer/call and deletion have no recovery.

`NEEDS_REVIEW`: `failure_code` `provider_review_required` (with `details.provider_status`, `details.failure_reason`), `amount_out_below_minimum` (swap below `min_amount_out`), `native_transaction_mismatch`, `native_transaction_unconfirmed` (30 min), `native_request_unconfirmed` (10 min), `provider_partially_failed`. `details.reason` says why. Stop polling, never retry or resend, then after resolution `getStatus(id, { refresh: true })`. `native_transaction_failed` ends `FAILED` instead.

Budget charges: released only with proof the action never spent (`details.never_executed` or `never_submitted`). `UNCERTAIN` and `NEEDS_REVIEW` keep their charge. Lapsed approvals end `FAILED` with `authorization_stale` or `expired` and `details.never_executed`; charge released.

## Error format

JSON:API document. Branch on `errors[0].code`, never on `title` or `detail`.

```json
{
  "errors": [
    {
      "status": "409",
      "code": "wallet_busy",
      "layer": "provider",
      "title": "Wallet busy",
      "detail": "The agent's wallet is running another money operation. Once it finishes, send this work again under a new Idempotency-Key; this one replays the refusal."
    }
  ],
  "meta": { "request_id": "6a1f2c0e-3b7d-4c2a-9e15-8f0d4b6a2c71" }
}
```

| Field                                                                   | Description                                                                                                                        |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `errors[].status`                                                       | HTTP status as a string                                                                                                            |
| `errors[].code`                                                         | Stable snake_case code                                                                                                             |
| `errors[].layer`                                                        | `request`, `auth`, `grant`, `policy`, `budget`, `balance`, `provider`, `api`                                                       |
| `errors[].title`, `errors[].detail`                                     | Human text                                                                                                                         |
| `errors[].meta.retryable`                                               | `true` when the identical request with the same key can succeed after `Retry-After`                                                |
| `errors[].meta.available_at`                                            | When a limit or cooldown frees up                                                                                                  |
| `errors[].meta.available_amount`                                        | `insufficient_balance`: spendable atomic amount (`available_raw`); `custody_native_balance_required`: native NEAR held (yoctoNEAR) |
| `errors[].meta.min_amount`                                              | `amount_too_low`: route minimum (atomic units of the asset sent); `custody_native_balance_required`: call cost (yoctoNEAR)         |
| `errors[].meta.quoted_min_amount_out`, `errors[].meta.quoted_amount_in` | (OpenAPI) On `below_min_amount_out` / `above_max_amount_in`: the fresh quote's figure                                              |
| `errors[].source.pointer`                                               | Field at fault (`/amount`, `/query/wait_ms`, `/path/agent_id`, `/header/…`)                                                        |
| `meta.request_id`                                                       | Also the `X-Request-Id` header. Quote it to support.                                                                               |

- `meta.retryable: true` comes with `Retry-After` (seconds). So does any `meta.available_at`, even on a recorded refusal (there it says when new work can succeed). `provider_rate_limited` always carries `Retry-After: 10`.
- `validation_failed` returns one entry per invalid field, up to 20.
- Unknown codes: handle by `layer` and HTTP status (4xx fix the request; 429/503 retry only with `meta.retryable`; other 5xx try later or contact support).

Decision rules:

- `meta.retryable: true`: same request, same key, after `Retry-After`. Server errors (`internal_error`, `database_busy`, `transaction_unconfirmed`) and `key_verification_unavailable` carry it because the request may have taken effect.
- No `meta.retryable`: repeating will not help now; it does not prove nothing was sent.
- New key only after a proven refusal that sent nothing (e.g. `policy_action_denied`, a recorded `wallet_busy`). `FAILED` or `REFUNDED` is not such proof (partial failures are `FAILED`): check details and balances first; never auto-retry.
- After a server error, a lost response, `intent_generation_recovery_required`, `operation_not_recoverable`, `operation_not_pending` or any `/recover` error: keep the key and `correlation_id`, read the status.
- No response at all: same request, same key.
- `202` with `UNCERTAIN`: not an error; poll, never resend under a new key.

## Error layers

| Layer      | Whose rule                                                           | What to do                                                                          |
| ---------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `request`  | Shape, ids, assets, addresses, minimums, idempotency, resource state | Fix the request                                                                     |
| `auth`     | API key, owner signature, nonce, intent, workload token, grant proof | Fix the credential or generate and sign a new intent                                |
| `grant`    | The grant                                                            | Send a live grant's token, or issue a grant                                         |
| `policy`   | Policy and account state                                             | Owner changes the policy, or wait for schedule/window                               |
| `budget`   | USD budget and price                                                 | Owner raises a cap, wait for `resets_at`, or a usable price                         |
| `balance`  | Agent balance                                                        | Fund the agent or send less                                                         |
| `provider` | Custody provider, 1Click, routing                                    | With `meta.retryable` same key after `Retry-After`; else change pair/amount or wait |
| `api`      | Internal, database, sponsor, RPC, quotas, rate limits                | With `meta.retryable` same key; else later or support                               |

## Error codes

Retry column: `Y` = carries `meta.retryable`; `At` = retryable at `available_at`; `N` = no. A refusal recorded as an action's outcome never carries `meta.retryable`.

### Request and authentication

| Code                           | Layer   | HTTP | Retry | Meaning / action                                                                                                                        |
| ------------------------------ | ------- | ---- | ----- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `validation_failed`            | request | 400  | N     | Field invalid; read `source.pointer` (zero amount, equal swap assets, wrong native tx kind, bad `one_click_quotes`, both grant headers) |
| `invalid_json`                 | request | 400  | N     | Body is not valid JSON                                                                                                                  |
| `invalid_api_key`              | auth    | 401  | N     | Missing, unknown, expired or revoked key                                                                                                |
| `api_key_retired`              | auth    | 401  | N     | Pre-portal key; create a new one                                                                                                        |
| `key_verification_unavailable` | api     | 503  | Y     | Portal could not confirm key; nothing sent; same key after `Retry-After`                                                                |
| `issuer_unavailable`           | api     | 503  | Y     | Token exchange could not read issuer keys                                                                                               |
| `not_found`                    | request | 404  | N     | No such endpoint                                                                                                                        |
| `internal_error`               | api     | 500  | Y     | May have taken effect; same key, never a new one                                                                                        |
| `invalid_cursor`               | request | 400  | N     | Use `next_cursor` exactly                                                                                                               |
| `operation_not_found`          | request | 404  | N     | No intent/execution with this id for this key and agent                                                                                 |
| `intent_not_found`             | request | 404  | N     | No such intent                                                                                                                          |
| `public_balance_exit_only`     | request | 400  | N     | `confidential: false` on swap, limit-orders, transfer, deposit (live and dry), or any `unshield`                                        |
| `tenant_not_found`             | auth    | 404  | N     | Partner account does not exist for this key                                                                                             |
| `subject_token_invalid`        | auth    | 401  | N     | Token exchange refused the subject token                                                                                                |
| `grant_proof_invalid`          | auth    | 401  | N     | `X-Grant-Proof` refused; sign a fresh proof                                                                                             |

### Idempotency

| Code                       | Layer   | HTTP | Retry | Meaning / action                                                |
| -------------------------- | ------- | ---- | ----- | --------------------------------------------------------------- |
| `idempotency_key_required` | request | 400  | N     | Send an `Idempotency-Key`                                       |
| `idempotency_conflict`     | request | 409  | N     | Key used with a different body (or different key on `/recover`) |
| `operation_retired`        | api     | 409  | N     | Operation behind this key retired; use a new key                |
| `database_busy`            | api     | 503  | Y     | May have taken effect; same key                                 |

### Rate limits and capacity

| Code                            | Layer    | HTTP | Retry                      | Meaning / action                                                                                                                  |
| ------------------------------- | -------- | ---- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `rate_limited`                  | api      | 429  | Y                          | Key, partner or edge per-IP rate                                                                                                  |
| `agent_creation_quota_exceeded` | api      | 429  | At                         | Daily agent limit                                                                                                                 |
| `deposit_quota_exceeded`        | api      | 429  | At                         | Agent's daily deposit address limit                                                                                               |
| `policy_change_throttled`       | policy   | 429  | At                         | Policy change within 10 minutes                                                                                                   |
| `agent_unfreeze_throttled`      | policy   | 429  | At                         | Unfreeze within 10 minutes                                                                                                        |
| `provider_rate_limited`         | provider | 429  | Y, except for an execution | Provider rate limiter refused before running; `Retry-After: 10`. Without `meta.retryable` it is recorded: new key after the wait. |
| `sponsor_busy`                  | api      | 503  | Y                          | generate/submit-intent: sponsor keys busy; nothing sent                                                                           |
| `sponsor_balance_insufficient`  | api      | 503  | Y                          | Service cannot pay network fees now                                                                                               |
| `wallet_sponsor_disabled`       | api      | 503  | N                          | Deployment does not sponsor owner transactions                                                                                    |

### Agents and lifecycle

| Code                      | Layer   | HTTP | Retry | Meaning / action                                    |
| ------------------------- | ------- | ---- | ----- | --------------------------------------------------- |
| `agent_not_found`         | request | 404  | N     | No such agent for your partner                      |
| `agent_not_bound`         | request | 409  | N     | Still onboarding; wait for `agent_create` `SUCCESS` |
| `agent_archived`          | policy  | 409  | N     | Restore first                                       |
| `agent_not_archived`      | request | 409  | N     | Only archived agents can be restored                |
| `agent_deleted`           | policy  | 409  | N     | Agent deleted                                       |
| `agent_deletion_pending`  | policy  | 409  | N     | Delete in progress                                  |
| `wallet_frozen`           | policy  | 409  | N     | Frozen; only `agent_unfreeze` resumes               |
| `wallet_already_frozen`   | request | 409  | N     | Already frozen                                      |
| `wallet_already_unfrozen` | request | 409  | N     | Not frozen                                          |
| `onboarding_not_found`    | request | 404  | N     | No onboarding                                       |
| `onboarding_not_pending`  | request | 409  | N     | No longer pending                                   |
| `onboarding_expired`      | request | 409  | N     | Signing window closed; new `agent_create`           |
| `onboarding_conflict`     | request | 409  | N     | Conflicts with agent state                          |

### Grants

| Code                          | Layer   | HTTP | Retry | Meaning / action                                                                                 |
| ----------------------------- | ------- | ---- | ----- | ------------------------------------------------------------------------------------------------ |
| `agent_grant_required`        | grant   | 403  | N     | Send a live grant's token or proof. At token exchange: verified token accepted by no live grant. |
| `grant_not_found`             | request | 404  | N     | No such grant                                                                                    |
| `grant_limit_reached`         | grant   | 409  | N     | 50 live grants                                                                                   |
| `grant_credential_reused`     | grant   | 409  | N     | Token already backs a grant                                                                      |
| `grant_expiry_invalid`        | grant   | 409  | N     | `expires_at` past or over 365 days                                                               |
| `grant_wallet_mismatch`       | grant   | 409  | N     | Grant for a different agent wallet                                                               |
| `grant_action_unsupported`    | request | 403  | N     | Action cannot run under a grant                                                                  |
| `grant_ambiguous`             | grant   | 409  | N     | Send `grant_id` at exchange                                                                      |
| `grant_session_limit_reached` | grant   | 429  | At    | 100 live sessions                                                                                |
| `grant_credential_invalid`    | request | 400  | N     | Federated credential could never be accepted                                                     |

### Refused by the account policy (nothing spent)

| Code                                | Layer  | HTTP | Retry | Meaning / action                                                                                |
| ----------------------------------- | ------ | ---- | ----- | ----------------------------------------------------------------------------------------------- |
| `policy_action_denied`              | policy | 403  | N     | Action not allowed                                                                              |
| `policy_destination_denied`         | policy | 403  | N     | Destination not allowed (incl. native NEAR, Solana sign-transfer, sign-intent receivers/quotes) |
| `policy_asset_denied`               | policy | 403  | N     | Spent asset not in `assets`                                                                     |
| `policy_transaction_limit_exceeded` | policy | 403  | N     | Above `per_transaction` (native NEAR and wNEAR share one cap)                                   |
| `policy_schedule_denied`            | policy | 403  | At    | Outside schedule; resubmit at `available_at`                                                    |
| `spend_budget_exceeded`             | budget | 403  | N     | USD budget too low; read `usage.budget` / `spend.budget`                                        |
| `policy_limit_exceeded`             | policy | 403  | N     | Hourly/daily/monthly per-asset limit                                                            |
| `policy_action_limit_exceeded`      | policy | 403  | N     | `max_actions_per_hour` used                                                                     |
| `policy_usage_unavailable`          | policy | 409  | N     | Earlier actions have no per-asset count yet                                                     |
| `approval_backlog_full`             | policy | 409  | N     | 100 requests already wait for the owner                                                         |
| `spend_price_unavailable`           | budget | 503  | N     | No usable USD price                                                                             |
| `policy_price_deviation_exceeded`   | policy | 403  | N     | Limit-order price outside bound (`/price`)                                                      |
| `market_price_unavailable`          | policy | 503  | N     | No fresh price for a limit-order asset                                                          |
| `policy_not_ready`                  | policy | 409  | N     | Latest policy revision not in force                                                             |
| `native_method_denied`              | policy | 403  | N     | Native method/contract/domain/primaryType not enabled                                           |
| `signing_policy_denied`             | policy | 403  | N     | Recipient not in `native.near.sign_message`                                                     |

### Refused by the wallet provider (decided before anything was sent)

| Code                              | Layer     | HTTP                       | Retry                          | Meaning / action                                                                                                    |
| --------------------------------- | --------- | -------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `policy_denied`                   | policy    | 409                        | N                              | Provider policy refuses (token, capability, destination, limit, rate)                                               |
| `policy_not_found`                | policy    | 409                        | N                              | Wallet has no policy in force yet                                                                                   |
| `insufficient_balance`            | balance   | 400, 409                   | N                              | Balance short; `meta.available_amount`. 400 from the API (no history row), 409 from the provider.                   |
| `wallet_busy`                     | provider  | 409                        | Y, except as recorded outcome  | One money action at a time. Recorded: new key after the other finishes.                                             |
| `amount_too_low`                  | request   | 400, 409                   | N                              | Below minimum; `meta.min_amount` when stated. Limit order under 0.1 USD: 400 `/quantity`.                           |
| `route_unavailable`               | provider  | 409                        | N                              | No route or liquidity; try another amount or pair under a new key                                                   |
| `invalid_address`                 | request   | 400, 409                   | N                              | Invalid recipient or non-existent named NEAR account                                                                |
| `recipient_storage_unregistered`  | request   | 409                        | N                              | NEAR recipient lacks NEP-141 `storage_deposit` on the token; register then new key                                  |
| `withdraw_preview_pending`        | provider  | 409                        | Y                              | Preview still running; same key shortly                                                                             |
| `withdraw_preview_expired`        | request   | 409                        | N                              | Preview older than 60 s; new key                                                                                    |
| `unsupported_chain`               | request   | 409                        | N                              | Provider does not route this chain                                                                                  |
| `unsupported_token`               | request   | 400, 409                   | N                              | Asset not supported (400 when not in `GET /v1/tokens`)                                                              |
| `provider_limit_reached`          | provider  | 429                        | At, except as recorded outcome | 1,000 custody operations per rolling 24 h used                                                                      |
| `refund_address_required`         | provider  | 409                        | N                              | Route needs a source-chain refund address the wallet lacks; use another asset or route                              |
| `custody_native_balance_required` | balance   | 409                        | N                              | Agent NEAR account cannot pay deposit plus gas; `meta.min_amount`, `meta.available_amount`                          |
| `request_failed`                  | provider  | 409                        | N                              | Provider refused; nothing sent                                                                                      |
| `provider_refused`                | provider  | 409 (400 on deposit quote) | N                              | Provider refused; change request, new key                                                                           |
| `below_min_amount_out`            | (OpenAPI) |                            |                                | Provider's fresh quote guarantees less than `min_amount_out`; `meta.quoted_min_amount_out`. Also a dry-run warning. |
| `above_max_amount_in`             | (OpenAPI) |                            |                                | Fresh quote needs more than `max_amount_in`; `meta.quoted_amount_in`. Also a dry-run warning.                       |
| `provider_spend_record_invalid`   | (OpenAPI) |                            |                                | Listed among execution refusals in the OpenAPI; not described                                                       |

On the deposit route, `amount_too_low`, `route_unavailable`, `invalid_address`, `unsupported_token` and `provider_refused` come from the quote and answer 400; no address was created.

### Provider and broadcast failures (may or may not have taken effect)

| Code                          | Layer    | HTTP | Retry                         | Meaning / action                                                                                                                                        |
| ----------------------------- | -------- | ---- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `provider_unavailable`        | provider | 503  | Y, except as recorded outcome | Provider or quote service did not answer (also sign-intent token listing, on-chain policy freeze read, deletion balance read). Check `GET /v1/network`. |
| `provider_response_invalid`   | provider | 502  | N                             | Unreadable provider answer; check status before retrying                                                                                                |
| `provider_request_mismatch`   | provider | 502  | N                             | Provider record differs; do not resend; contact support                                                                                                 |
| `provider_credential_invalid` | provider | 502  | N                             | API's provider credential failed; contact support                                                                                                       |
| `provider_signature_invalid`  | provider | 502  | N                             | Native signature did not verify; discarded                                                                                                              |
| `transaction_unconfirmed`     | api      | 503  | Y                             | Broadcast, not confirmed; poll or same key; never new work                                                                                              |

### Executions, recover and approvals

| Code                             | Layer    | HTTP | Retry | Meaning / action                                             |
| -------------------------------- | -------- | ---- | ----- | ------------------------------------------------------------ |
| `operation_kind_mismatch`        | request  | 409  | N     | `correlation_id` is not this kind                            |
| `operation_not_pending`          | request  | 409  | N     | No longer pending                                            |
| `operation_not_recoverable`      | api      | 409  | N     | Not a recoverable `UNCERTAIN` execution                      |
| `operation_recovery_unavailable` | api      | 409  | N     | Another recovery running                                     |
| `execution_not_cancellable`      | request  | 409  | N     | Only waiting `QUEUED` can be cancelled                       |
| `limit_order_not_found`          | request  | 404  | N     | No such order for this agent                                 |
| `near_rpc_unavailable`           | api      | 503  | Y     | NEAR RPC did not answer (transfer recipient check, deletion) |
| `timelock_payload_missing`       | api      | 409  | N     | Queued request payload missing; support                      |
| `approval_not_found`             | request  | 404  | N     | No such approval                                             |
| `approval_changed`               | request  | 409  | N     | Approval changed; read again                                 |
| `approval_closed`                | request  | 409  | N     | No longer pending; do not retry                              |
| `approval_not_recorded`          | request  | 409  | N     | Resend the same vote in a few minutes                        |
| `approval_vote_unsupported`      | provider | 409  | N     | No such wallet build; ask operator                           |
| `approval_signature_invalid`     | auth     | 401  | N     | Provider refused vote signature or key                       |
| `approval_not_allowed`           | auth     | 403  | N     | Wallet policy does not admit this approver                   |
| `approval_already_voted`         | request  | 409  | N     | Already voted                                                |

### Owner intents and signatures

| Code                                  | Layer   | HTTP     | Retry | Meaning / action                                                                                   |
| ------------------------------------- | ------- | -------- | ----- | -------------------------------------------------------------------------------------------------- |
| `intent_expired`                      | auth    | 409      | N     | Window closed; generate new                                                                        |
| `intent_payload_mismatch`             | auth    | 409      | N     | Submit payload exactly as generated                                                                |
| `intent_standard_mismatch`            | auth    | 409      | N     | Use `intent.standard`                                                                              |
| `intent_type_mismatch`                | request | 409      | N     | `type` differs from the intent                                                                     |
| `intent_not_pending`                  | request | 409      | N     | No longer waiting for signature                                                                    |
| `intent_generation_recovery_required` | api     | 409      | N     | Earlier generate with this key unfinished; same key and body shortly                               |
| `signer_mismatch`                     | auth    | 409      | N     | Signature from a different key than `signer`                                                       |
| `owner_nonce_invalid`                 | auth    | 409      | N     | Intent used or expired                                                                             |
| `owner_counter_conflict`              | auth    | 409      | N     | Signatures raced; generate and sign again                                                          |
| `owner_epoch_invalid`                 | auth    | 409      | N     | Grant intent signed for an earlier owner state                                                     |
| `owner_mismatch`                      | auth    | 403, 409 | N     | Signer is not the owner                                                                            |
| `owner_type_unsupported`              | auth    | 400      | N     | Owner type not accepted (EVM off by default)                                                       |
| `signature_invalid`                   | auth    | 400      | N     | Not a wallet signature format                                                                      |
| `owner_proof_invalid`                 | auth    | 401      | N     | Signature does not verify                                                                          |
| `invalid_nonce`                       | request | 400      | N     | Owner proof nonce not 32 bytes                                                                     |
| `invalid_public_key`                  | request | 400      | N     | Owner public key invalid                                                                           |
| `owner_key_not_full_access`           | auth    | 403      | N     | NEAR key not full access                                                                           |
| `owner_verification_unavailable`      | api     | 502      | Y     | NEAR could not verify the owner key                                                                |
| `wallet_authorization_required`       | auth    | 401      | N     | Passkey/EVM owners must send a wallet authorization                                                |
| `wallet_authorization_invalid`        | auth    | 400, 401 | N     | Sign again with the same wallet                                                                    |
| `wallet_authorization_expired`        | auth    | 409      | N     | Generate new                                                                                       |
| `wallet_authorization_unresolved`     | auth    | 401      | N     | Wallet account could not be resolved                                                               |
| `wallet_resolver_unavailable`         | api     | 503      | Y     | Retry shortly                                                                                      |
| `wallet_rpc_unavailable`              | api     | 503      | N     | NEAR unreachable; later                                                                            |
| `owner_command_domain_invalid`        | auth    | 409      | N     | Old message format; generate new                                                                   |
| `owner_command_expired`               | auth    | 409      | N     | Generate new                                                                                       |
| `owner_command_stale`                 | auth    | 409      | N     | Earlier owner state, or restored deletion; sign again                                              |
| `owner_command_target_mismatch`       | auth    | 409      | N     | Action or target differs                                                                           |
| `owner_control_expired`               | auth    | 409      | N     | Generate new                                                                                       |
| `authorization_stale`                 | auth    | 409      | N     | Out of date (e.g. after policy change); nothing sent. Owner intent: generate new; action: new key. |

### Policy updates

A relayed on-chain `policy_update` whose receipt fails ends `FAILED` with `policy_transaction_failed`.

| Code                                    | Layer     | HTTP | Retry | Meaning / action                                                |
| --------------------------------------- | --------- | ---- | ----- | --------------------------------------------------------------- |
| `policy_revision_conflict`              | policy    | 409  | N     | Re-read policy, regenerate                                      |
| `policy_reconciliation_required`        | policy    | 409  | N     | Another policy intent pending                                   |
| `policy_blocks_delete`                  | policy    | 409  | N     | Old-shape policy cannot delete; `policy_update` first           |
| `policy_commitment_mismatch`            | policy    | 409  | N     | Regenerate                                                      |
| `policy_state_conflict`                 | policy    | 409  | N     | Already applied or other state                                  |
| `policy_not_pending`                    | request   | 409  | N     | No longer waiting                                               |
| `policy_owner_mismatch`                 | policy    | 409  | N     | Policy owner differs from agent owner                           |
| `policy_provider_change_requires_relay` | policy    | 409  | N     | Wallet-rule change prepared off-chain; regenerate               |
| `policy_deposit_limit`                  | policy    | 409  | N     | Too much storage; fewer destinations                            |
| `policy_too_large`                      | policy    | 400  | N     | Encrypted policy over 15,360 bytes                              |
| `policy_delegate_invalid`               | auth      | 400  | N     | Malformed signed transaction                                    |
| `policy_delegate_action_invalid`        | auth      | 400  | N     | Unaccepted action                                               |
| `policy_delegate_action_mismatch`       | auth      | 409  | N     | Differs from generated                                          |
| `policy_delegate_signature_invalid`     | auth      | 401  | N     | Signature does not verify                                       |
| `policy_delegate_owner_mismatch`        | auth      | 403  | N     | Signed by another account or key                                |
| `policy_delegate_expired`               | auth      | 409  | N     | Can no longer execute on NEAR                                   |
| `policy_storage_changed`                | policy    | 409  | N     | Storage cost changed; new intent                                |
| `provider_policy_mismatch`              | provider  | 409  | N     | Provider policy differs; regenerate                             |
| `provider_policy_unavailable`           | provider  | 503  | N     | Wallet policy unreadable or absent                              |
| `policy_locked`                         | (OpenAPI) |      |       | Listed for generate/submit-intent in the OpenAPI; not described |
| `policy_storage_beneficiary_mismatch`   | (OpenAPI) |      |       | Listed for generate-intent in the OpenAPI; not described        |

### Agent wallet state (mostly contact support)

| Code                               | Layer    | HTTP | Retry | Meaning / action                           |
| ---------------------------------- | -------- | ---- | ----- | ------------------------------------------ |
| `wallet_not_provisioned`           | api      | 409  | N     | Wait for onboarding                        |
| `wallet_not_active`                | api      | 409  | N     | Read the agent                             |
| `wallet_provisioning_failed`       | api      | 502  | N     | New `agent_create`                         |
| `wallet_provisioning_uncertain`    | api      | 409  | N     | Poll `agent_create`; do not create another |
| `wallet_network_unsupported`       | api      | 409  | N     | Network unsupported                        |
| `wallet_code_untrusted`            | api      | 409  | N     | Support                                    |
| `wallet_code_mismatch`             | api      | 409  | N     | Support                                    |
| `wallet_account_mismatch`          | auth     | 409  | N     | Support                                    |
| `wallet_conflict`                  | api      | 409  | N     | Support                                    |
| `wallet_mismatch`                  | auth     | 409  | N     | Different wallet than the agent's          |
| `wallet_policy_signer_unsupported` | api      | 409  | N     | Owner type cannot sign this policy         |
| `wallet_request_type_mismatch`     | auth     | 409  | N     | Wrong signed request type                  |
| `wallet_request_mismatch`          | auth     | 409  | N     | Signed request differs from generated      |
| `wallet_request_expired`           | auth     | 409  | N     | Generate new                               |
| `wallet_request_signature_invalid` | auth     | 401  | N     | Does not verify                            |
| `storage_funding_mismatch`         | api      | 409  | N     | Support                                    |
| `evm_public_key_mismatch`          | auth     | 409  | N     | EVM key does not match owner               |
| `invalid_intents_response`         | provider | 502  | N     | NEAR Intents answer unreadable; later      |

### Deleting an agent

| Code                          | Layer   | HTTP | Retry | Meaning / action                                     |
| ----------------------------- | ------- | ---- | ----- | ---------------------------------------------------- |
| `limit_orders_open`           | api     | 409  | N     | Resting orders not payout-final; freeze, wait, retry |
| `deletion_assets_remaining`   | balance | 409  | N     | Balance would be destroyed; withdraw first           |
| `delete_submission_uncertain` | api     | 409  | N     | Poll; do not generate another delete                 |
| `deletion_unavailable`        | api     | 503  | N     | Later                                                |
| `operation_result_invalid`    | api     | 409  | N     | Support                                              |

### Native accounts

| Code                              | Layer     | HTTP | Retry | Meaning / action                                                                          |
| --------------------------------- | --------- | ---- | ----- | ----------------------------------------------------------------------------------------- |
| `signing_recipient_forbidden`     | policy    | 403  | N     | `intents.near`/`intents.far` never recipients                                             |
| `native_contract_forbidden`       | policy    | 403  | N     | Transfer to or call of NEAR Intents contracts                                             |
| `intents_payload_invalid`         | request   | 400  | N     | Not canonical payload JSON                                                                |
| `intents_deadline_invalid`        | request   | 400  | N     | Bad or too-far deadline                                                                   |
| `intents_signer_mismatch`         | request   | 403  | N     | Wrong `signer_id`                                                                         |
| `intents_type_forbidden`          | policy    | 403  | N     | Non-`transfer` intent                                                                     |
| `intents_contract_forbidden`      | policy    | 403  | N     | Bad `verifying_contract` or receiver                                                      |
| `intents_payload_use_sign_intent` | policy    | 403  | N     | Use `sign-intent`                                                                         |
| `solana_transaction_forbidden`    | policy    | 403  | N     | Not exactly one allowed transfer                                                          |
| `invalid_hex_payload`             | request   | 400  | N     | `message` not valid hex                                                                   |
| `invalid_utf8_payload`            | request   | 400  | N     | Hex does not decode to UTF-8                                                              |
| `payout_authorization_invalid`    | (OpenAPI) |      |       | `payout_authorization_id` unknown, unsigned, reused, expired, wrong key or previous owner |

`payout_authorize` status failure codes (OpenAPI): `payout_authorization_expired`, `payout_authorization_voided`, `payout_authorization_refused`.

### Transparency, receipts, releases

| Code                                        | Layer     | HTTP | Retry | Meaning / action                                      |
| ------------------------------------------- | --------- | ---- | ----- | ----------------------------------------------------- |
| `transparency_log_disabled`                 | api       | 501  | N     | No transparency log on this deployment                |
| `transparency_checkpoint_behind`            |           | 409  |       | Log smaller than `from_size`; fetch fresh head        |
| `receipt_not_available`                     | request   | 409  | N     | No receipt (not settled, failed, other type, expired) |
| `releases_unavailable`, `release_not_found` | (OpenAPI) |      |       | Releases feed errors                                  |

Status-only `failure_code` values seen in the docs: `settlement_overdue`, `amount_out_below_minimum`, `provider_review_required`, `provider_partially_failed`, `native_transaction_failed`, `native_transaction_mismatch`, `native_transaction_unconfirmed`, `native_request_unconfirmed`, `deposit_expired`, `deposit_address_missing`, `expired`, `policy_transaction_failed`.
