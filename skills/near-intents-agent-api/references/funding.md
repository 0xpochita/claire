# Funding an agent, balances, shield

Source: https://docs.near-intents.org/integration/agent-api/funding.md, https://docs.near-intents.org/integration/agent-api/quickstart/execute-actions.md, https://docs.near-intents.org/integration/agent-api/concepts.md

The agent's account is its confidential balance on NEAR Intents. Fund it from any supported chain with a one-time 1Click deposit address. Some agents also hold a legacy public balance that can only be emptied: `shield` moves it to confidential, or `withdraw` with `confidential: false` pays it out.

- Deposit address: `POST /v1/agents/{agent_id}/deposit` with `X-API-Key` and `Idempotency-Key`. No grant, no owner signature, never spends the agent's funds. Destinations, USD budget, timelock and schedule do not apply. Only a frozen agent refuses it.
- Refunds always go to the agent's own balance. No refund address to choose.
- 100 deposit addresses per agent per rolling 24 hours.

## Create a deposit address

```typescript
const deposit = await api.deposit(
  agentId,
  {
    origin_asset: "nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near",
    amount: "10000000",
  },
  { idempotencyKey: "deposit-user-123-1" },
);
const { details } = deposit;
console.log(
  deposit.status,
  details.deposit_address,
  details.memo,
  details.min_amount,
  details.expires_at,
);
const funded = await settled(deposit.correlation_id);
```

```bash
curl -X POST "$NEAR_INTENTS_AGENT_API_URL/v1/agents/$AGENT_ID/deposit" \
  -H "X-API-Key: $NEAR_INTENTS_AGENT_API_KEY" \
  -H "Idempotency-Key: deposit-user-123-1" \
  -H "Content-Type: application/json" \
  -d '{ "origin_asset": "nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near" }'
```

Request:

| Field               | Required | Description                                                                                                  |
| ------------------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| `origin_asset`      | Yes      | Exact `asset_id` from `GET /v1/tokens` of the token the sender holds; fixes chain and token                  |
| `amount`            | No       | Exact deposit in atomic units of `origin_asset`. Omit to accept any amount at or above `details.min_amount`. |
| `destination_asset` | No       | Asset credited, when it differs; converted on arrival                                                        |
| `confidential`      | No       | Default `true`. `false` is refused with `public_balance_exit_only` (400).                                    |
| `note`              | No       | Private note (see `executions.md`)                                                                           |

Response (`status: "PENDING_DEPOSIT"`, `correlation_id` `op_…`):

| Field                     | Description                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `details.deposit_address` | The only place to send funds. If missing, send nothing.                                                                  |
| `details.memo`            | Send with the deposit on chains that require one                                                                         |
| `details.min_amount`      | Smallest credited deposit in atomic units (equals `amount` when exact)                                                   |
| `details.expires_at`      | Quote end. An unpaid address stays open one more day, then ends `FAILED` with `deposit_expired`. Authoritative deadline. |
| `details.refund_to`       | The agent's own NEAR Intents account; every refund goes here                                                             |
| `details.deposit_seen_at` | Optional. When funds were first seen; absent until then                                                                  |

- The `correlation_id` is never an address.
- Without `amount` the address stays open 3 days and credits any payment at or above `min_amount`. With `amount` it is quoted for exactly that amount for about a day.
- One key makes one address. Same key and body return the same address; a new key creates a new address. Save the key before sending.
- Lost response: `GET /v1/agents/{agent_id}/operations?idempotency_key=deposit-user-123-1` returns the allocation with `details.deposit_address`. Send no funds until you have it.
- Address creation is never replayed automatically after a lost provider response, and deposits cannot be `recover`ed. Only use an address a successful response returned.

## Deposit status

| Status            | Meaning                                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PENDING_DEPOSIT` | Waiting for funds                                                                                                                                                                                                |
| `PROCESSING`      | Funds arrived, being credited                                                                                                                                                                                    |
| `SUCCESS`         | Credited. Final.                                                                                                                                                                                                 |
| `REFUNDED`        | Returned to `details.refund_to` with `details.refund_tx_hash`. Final.                                                                                                                                            |
| `FAILED`          | Did not complete; `failure_code` says why. Final. Unpaid one day after `expires_at`: `deposit_expired`. No `deposit_address` ten minutes after creation: `deposit_address_missing` (nothing can have been paid). |

- A deposit with a known deposit transaction or amount never expires; it stays open until 1Click settles or refunds.
- A payment into an address that ended `deposit_expired` reopens the deposit, which then follows 1Click to `SUCCESS` or `REFUNDED`.
- Wrong amount, late payment or failed conversion refund into the same balance the deposit targeted.
- On `agent_delete`, pending deposit addresses close `FAILED` with `agent_deleted`; funds sent later are lost.

Other ways to fund: transfer from any NEAR Intents account to `agent.wallet.near_account_id`, or `transfer` from another agent under a grant (subject to its destinations).

## Balances

`GET /v1/agents/{agent_id}/balances` (`api.getBalances(agentId, { source?, asset? })`). `source` defaults to `confidential`; `source=public` reads the legacy public balance.

```json
{
  "near_account_id": "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2",
  "source": "confidential",
  "balances": [
    {
      "asset_id": "nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near",
      "symbol": "USDC",
      "decimals": 6,
      "blockchain": "base",
      "price": 0.999756,
      "price_updated_at": "2026-10-07T17:08:00.591Z",
      "price_expires_at": "2026-10-07T17:18:00.591Z",
      "balance_raw": "10000000",
      "balance": "10",
      "available_raw": "10000000",
      "available": "10"
    }
  ]
}
```

- `balance_raw`: exact atomic amount for arithmetic and request amounts. `balance`: exact decimal for display, or `null` when decimals are unknown.
- `available_raw`, `available`: what a new request can still spend (balance less queued or timelocked work not yet dispatched). Read these instead of computing.
- Dispatched work leaves the balance a few seconds after dispatch. A request for all of `available_raw` sent in that window passes the API check and then fails at the provider. Wait for `balance_raw` to drop before spending the remainder.
- `price` is `null` when there is no recent price: treat as unknown, not zero.

## Shield and the legacy public balance

`shield` moves the legacy public balance to the confidential balance. Needs a grant and `confidential: true` in the policy. Body `{ asset, amount }`.

```typescript
const assistant = api.forGrant(grantToken);
const shielded = await assistant.shield(agentId, {
  asset: "nep141:usdt.tether-token.near",
  amount: "5000000",
});
```

| Check                                       | Shield               |
| ------------------------------------------- | -------------------- |
| Grant                                       | Required             |
| Policy                                      | `confidential: true` |
| Destination rule                            | Not applicable       |
| USD budget                                  | Not counted          |
| Per-asset limits and `max_actions_per_hour` | Counted              |
| Timelock and schedule                       | Yes                  |
| Owner approval                              | Yes, when on         |

`unshield` is always refused with `public_balance_exit_only` (400), whatever its body. Unshields recorded earlier still read and settle. To empty a public balance without shielding, `withdraw` with `confidential: false`. Moving funds between balances does not refund earlier USD budget usage.

## Errors

| Code                                                                                         | Status   | Meaning                                                                        |
| -------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------ |
| `unsupported_token`                                                                          | 400      | `origin_asset` or `destination_asset` not in `GET /v1/tokens`                  |
| `amount_too_low`                                                                             | 400      | Below the route minimum. Omit `amount`, or send at least `meta.min_amount`.    |
| `route_unavailable`                                                                          | 400      | No route for this pair now. Nothing created.                                   |
| `provider_refused`                                                                           | 400      | Quote service refused these terms (see `detail`). Change the request, new key. |
| `provider_unavailable`                                                                       | 503      | Quote service did not answer. Nothing created. Check `GET /v1/network`, retry. |
| `deposit_quota_exceeded`                                                                     | 429      | Agent's daily address limit. Retry at `meta.available_at` (`Retry-After` too). |
| `invalid_address`                                                                            | 400      | Provider refused an address for this route                                     |
| `public_balance_exit_only`                                                                   | 400      | `confidential: false` on a deposit, or any `unshield`                          |
| `wallet_frozen`                                                                              | 409      | Agent frozen; no deposit address until unfrozen                                |
| `policy_action_denied`                                                                       | 403      | (shield, deposit) Policy has `confidential: false`                             |
| `policy_transaction_limit_exceeded`, `policy_limit_exceeded`, `policy_action_limit_exceeded` | 403      | (shield) Per-asset limits or hourly action count                               |
| `policy_denied`                                                                              | 409      | (shield) Wallet provider's policy refuses                                      |
| `insufficient_balance`                                                                       | 400, 409 | (shield) Balance does not cover the amount; `meta.available_amount`            |
