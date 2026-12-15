# Policies and limits

Source: https://docs.near-intents.org/integration/agent-api/policies-and-limits.md, https://docs.near-intents.org/integration/agent-api/concepts.md, https://docs.near-intents.org/integration/agent-api/quickstart/create-an-agent.md

One policy per agent, shared by every grant. It says what any grant may do. Each `policy_update` replaces the complete policy (send every rule) and names the `expected_revision`. It is in force only once `status` is `APPLIED` and `provider_policy_synced` is `true`; until then actions fail with `policy_not_ready`.

## Common choices

| You want                                                                                      | Set                                                                  |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Trade, never send funds out                                                                   | `actions: ["swap"]`, `destinations: { "mode": "only", "list": [] }`  |
| Rest orders at a price                                                                        | `actions: ["limit_order"]`, `limit_order.max_deviation_bps`          |
| Pay only known recipients                                                                     | `actions: ["transfer", "withdraw"]` and list each in `destinations`  |
| Dollar ceiling across all assets                                                              | `budget.daily_usd`, `weekly_usd` or `monthly_usd`                    |
| Cap on one asset                                                                              | `limits.per_transaction` or `limits.daily` for that `asset_id`       |
| Time to react before money moves                                                              | `timelock_ms`, cancel with `execution_cancel`                        |
| Owner approves each action                                                                    | `owner_approval: true`                                               |
| Business hours only                                                                           | `schedule` with `mode: "only"`                                       |
| Private balances                                                                              | `confidential: true`                                                 |
| Agent logs in to a service                                                                    | `native.near.sign_message` with the service's NEAR account or domain |
| Agent uses its own EVM or Solana key                                                          | `native.evm` or `native.solana`, one method at a time                |
| Agent logs in with Solana                                                                     | `native.solana.sign_in` with the service's domain                    |
| Agent signs NEAR Intents transfers, 1Click deposits or withdrawals from its EVM or Solana key | `native.evm.sign_intent` or `native.solana.sign_intent`              |

## Example

```json
{
  "frozen": false,
  "actions": ["swap", "transfer", "withdraw"],
  "confidential": true,
  "owner_approval": false,
  "assets": "any",
  "limits": {
    "per_transaction": { "nep141:usdt.tether-token.near": "100000000" },
    "daily": { "nep141:usdt.tether-token.near": "500000000" }
  },
  "max_actions_per_hour": 20,
  "destinations": {
    "mode": "only",
    "list": [
      {
        "action": "withdraw",
        "chain": "base",
        "address": "0x1111111111111111111111111111111111111111",
        "memo": null
      },
      { "action": "transfer", "address": "alice.near", "confidential": true }
    ]
  },
  "budget": { "daily_usd": "200", "weekly_usd": "1000", "monthly_usd": null },
  "timelock_ms": 0,
  "schedule": {
    "mode": "only",
    "time_zone": "Europe/Berlin",
    "windows": [{ "days": ["mon", "tue", "wed", "thu", "fri"], "start": "09:00", "end": "18:00" }]
  }
}
```

Every field is required except `schedule`, `native` and `limit_order`. Amounts are atomic-unit strings, durations milliseconds, names snake_case.

## Fields

| Field                  | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frozen`               | `true` stops every action, new deposit addresses included, until unfreeze                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `actions`              | Any of `swap`, `transfer`, `withdraw`, `limit_order`. Deposits need no action; only `frozen` refuses them.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `confidential`         | `true` allows `shield` and the confidential form of every allowed action. A newly signed policy (`agent_create`, `policy_update`) must set `true`, and every `transfer` destination must have `confidential: true`. A stored policy with it off still applies: the agent can read balances, withdraw from the legacy public balance and be frozen; it needs a `policy_update` turning it on before it can shield.                                                                                                                |
| `owner_approval`       | `true` makes every money action except deposits wait for the owner's vote                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `assets`               | `"any"` or up to 128 exact `asset_id`s the agent may spend. `"*"` fails `validation_failed`. NEAR is `nep141:wrap.near` (`near`/`native` fail). A swap may buy an unlisted asset, but the agent cannot sell, transfer or withdraw it until listed.                                                                                                                                                                                                                                                                               |
| `limits`               | Optional per-asset caps in atomic units: `per_transaction`, `hourly`, `daily`, `monthly`, each mapping `asset_id` to amount. `"*"`, `near`, `native` refused as keys. A `nep141:wrap.near` cap also binds the agent's native NEAR at the wallet provider, counted apart from wNEAR spends.                                                                                                                                                                                                                                       |
| `max_actions_per_hour` | Most money actions per hour, or `null`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `destinations`         | Where withdrawals and transfers may go (below). Required in the `agent_create` policy.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `budget`               | `daily_usd`, `weekly_usd`, `monthly_usd` (below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `timelock_ms`          | Delay before every money action, `0` to 30 days (`2592000000`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `schedule`             | Optional weekly windows (below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `limit_order`          | Optional `{ max_deviation_bps }`, integer `0`-`300`. Omitted = `{ "max_deviation_bps": 100 }`.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `native`               | Optional. `{ near: { sign_message, transfer, call }, evm: { sign_typed_data, sign_message, sign_intent?, sign_transaction }, solana: { sign_in?, sign_message, sign_intent?, sign_transfer?, sign_transaction } }`. When present every key is required except `evm.sign_intent`, `solana.sign_in`, `solana.sign_intent`, `solana.sign_transfer`. Omitted = every method off. `intents.near` and `intents.far` are never allowed for the NEAR key (`validation_failed`). Changing `native` is on-chain. See `native-accounts.md`. |

Warning on `native`: budget, timelock, schedule and owner approval never stop native methods; `destinations` stops only the NEAR a transfer sends or a call attaches, and a Solana `sign-transfer` recipient. A call can move anything the listed contract holds for the agent. `sign_intent`, `solana.sign_in` and `solana.sign_transfer` are the bounded switches.

Enforcement: the API enforces `destinations`, `budget`, `timelock_ms`, `schedule` and the limit-order price bound; it also counts per-asset window limits and `max_actions_per_hour`, and refuses disallowed actions (`policy_action_denied`) and frozen agents (`wallet_frozen`) before the provider. The wallet provider enforces actions, assets, limits (incl. `per_transaction`), `max_actions_per_hour`, owner approval and freeze; its refusal is `policy_denied`. No layer overrides or adds allowance to another: a larger USD budget never lifts a per-asset limit.

## Destinations

| `mode`   | Meaning                                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `only`   | Exactly the listed entries. Empty list sends nothing out.                                                                                                                             |
| `except` | Blocks listed addresses by any route (transfer public or confidential, withdrawal on any chain under any memo, native NEAR sent, counted as withdrawal on chain `near`). Best effort. |
| `any`    | Everything. `list` must be empty.                                                                                                                                                     |

Safe start: `{ "mode": "only", "list": [] }` (swaps and shield work, nothing leaves). Up to 256 entries:

| Entry            | Fields                                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| Withdraw address | `action: "withdraw"`, `chain`, `address`, `memo` (string or `null`). With `only`, memo must match exactly. |
| Transfer account | `action: "transfer"`, `address` (NEAR Intents account), `confidential: true`                               |

- Canonical chain id (`eth`, not `ethereum`); lowercase hex for EVM addresses incl. `hyperevm`, `adi`, `hood`.
- Comparison is canonical: bech32 (`btc`, `ltc`, Cardano `addr1`, Zcash `zs1`/`u1`, `aleo`) and Bitcoin Cash CashAddr match any case, with or without `bitcoincash:`; `starknet`, `sui`, `aptos`, `movement` hex match any case and with or without leading zeros; base58 keeps exact case.
- `except` does not match other encodings of the same account (TON raw/bounceable, XRP X-address, Stellar M-address, Tron hex, Bitcoin Cash legacy) or payments through an intermediary. Use `only` when the recipient matters.
- Adding a destination is one `policy_update`; every live grant can use it at once.
- `destinations` does not apply to limit orders (proceeds return to the funding balance).

## Per-asset limits

The API counts `limits.hourly`, `daily`, `monthly` and `max_actions_per_hour` per agent, shared by every grant, at the dispatch commitment (so parallel requests cannot pass a limit together). The wallet provider checks again, plus `per_transaction`.

- Swaps, limit orders, withdrawals, transfers and shield count at the amount leaving the balance. A limit order counts when placed; cancel does not count or give back.
- `near` and `nep141:wrap.near` share one count. With several limits on one asset, the smallest applies.
- Pending, held and uncertain actions count until known. Completed actions count for the full hour, day or 30 days after completion. Provably never-run actions stop counting.
- Removing a limit keeps usage; adding it back counts the same history.
- The policy read reports configured limits, not what is left in a window.

Errors: `policy_transaction_limit_exceeded` (403) above `per_transaction`, before anything is recorded. `policy_limit_exceeded` (403) over hourly/daily/monthly. `policy_action_limit_exceeded` (403) over the hourly action count. `policy_usage_unavailable` (409) when earlier actions have no count yet. A new execution refused here records nothing: no operation, no `FAILED` status, no charge; the same key is re-judged. A `FAILED` row is recorded only when a request loses a concurrent race at the dispatch commitment, or a timelocked request is released over budget or a limit.

## Read the policy

`GET /v1/agents/{agent_id}/policy` (`api.getPolicy(agentId)`):

| Field                            | Description                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `revision`                       | Current revision; pass as `expected_revision`. `null` until the first.                                                   |
| `policy_hash`                    | Hash of the policy                                                                                                       |
| `status`                         | `NONE`, `SIGNED`, `APPLIED`, `FAILED`                                                                                    |
| `applied_at`, `transaction_hash` | When it took effect. `transaction_hash` `null` for off-chain changes.                                                    |
| `provider_policy_synced`         | `true` when the provider's rules match the applied revision                                                              |
| `cooldowns`                      | `policy_change_available_at`, `unfreeze_available_at`                                                                    |
| `policy`                         | Complete policy to edit and sign, or `null`                                                                              |
| `usage`                          | `budget` (three caps with current period) and `timelock` (`delay_ms`, `scheduled_count`). Not part of the signed policy. |

`GET /v1/agents/{agent_id}/policy/history`: signed revisions newest first; `limit` 1-100 and `cursor`.

## Update the policy

```typescript
const current = await api.getPolicy(agentId);
if (current.policy === null || current.revision === null) throw new Error("policy_not_ready");

const generated = await api.generateIntent(
  {
    type: "policy_update",
    agent_id: agentId,
    expected_revision: current.revision,
    policy: { ...current.policy, budget: { ...current.policy.budget, daily_usd: "200" } },
  },
  { idempotencyKey: `policy-${agentId}-r${current.revision + 1}` },
);
const signedData = await signWithWallet(generated.intent);
await api.submitIntent({
  type: "policy_update",
  correlation_id: generated.correlation_id,
  signed_data: signedData,
});
const done = await api.getStatus(generated.correlation_id, { waitMs: 30_000 });
```

- Changes to only `destinations`, `budget`, `timelock_ms`, `schedule` or `limit_order` (`max_deviation_bps`): off-chain message, applied on submit, `transaction_hash: null`.
- Any other field (incl. `native`, adding or removing `limit_order` in `actions`): written on-chain; new actions pause (`policy_not_ready`) until the transaction and provider read-back confirm; service pays gas.
- `policy_revision_conflict`: re-read and generate again. `policy_reconciliation_required`: another policy intent is still signable or settling; wait.
- `policy_too_large` (400): encrypted form over 15,360 bytes.
- On-chain change reads freeze state from chain: `provider_unavailable` (503, retryable; same key) or `provider_policy_unavailable` (503) if no policy record.
- `policy_storage_changed` (409) on submit: storage cost changed; generate and sign a new intent.
- Every policy change invalidates actions admitted under the previous revision but not dispatched (e.g. queued): they fail with `authorization_stale`.
- Applying a policy that no longer lists `limit_order` cancels resting limit orders (best effort, retried).

### Cooldowns

| Change                 | Cooldown                   |
| ---------------------- | -------------------------- |
| Ordinary policy change | 10 minutes before the next |
| `agent_freeze`         | None                       |
| `agent_unfreeze`       | Its own 10 minutes         |

Inside the window: `policy_change_throttled` or `agent_unfreeze_throttled` (429) with `errors[0].meta.available_at` and `Retry-After`. Doc inconsistency: the concepts page also says "5 minutes by default"; the policies page, authentication page and quotas say 10 minutes.

## USD budget

Each cap is a USD string with at most two decimals, or `null`.

| Field         | Period                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| `daily_usd`   | 24 hours, repeating from when the cap was turned on                                                         |
| `weekly_usd`  | 7 days, repeating from that moment                                                                          |
| `monthly_usd` | Same date and time each month (UTC), clamped to the last day of shorter months (Jan 31 -> Feb 28 -> Mar 31) |

- `"0"` allows no counted spending. Set all three on every update.
- One budget per agent, shared by every grant. No per-grant budgets.
- Changing an amount keeps the period (raise $200 to $300 with $110 counted leaves $190).
- Periods are fixed, not rolling: spending can bunch at a reset (up to twice the cap within minutes). Bound bursts with a shorter cap, hourly `limits` or `timelock_ms`.
- A cap counts only while on; turning on starts a new period, no backfill.

| Counted                                            | Not counted                                      |
| -------------------------------------------------- | ------------------------------------------------ |
| `swap` at its input amount                         | `shield`                                         |
| `limit_order` at the amount it spends, when placed | Cancelling a limit order (charge not returned)   |
| `withdraw`, `transfer` at their amount             | Deposits (and they do not refund usage)          |
|                                                    | Native requests, including native NEAR transfers |

- Gross activity: internal swaps count. Withdrawals to your own account elsewhere count; deposits back do not credit.
- Counted at USD value when the execution dispatches (a queued one counts when it runs).
- Prices come from the `GET /v1/tokens` list; usable only if updated less than 10 minutes ago with matching decimals. Otherwise `spend_price_unavailable` (503) instead of counting as free. Agents with no cap need no prices. Value rounded up once to the micro-dollar.
- Charged at the dispatch commitment in the same DB transaction, so concurrency cannot exceed a cap. Over budget: `spend_budget_exceeded` (403), nothing recorded. A timelocked one is judged at release and ends `FAILED` with that code.
- A charge is released only when the provider provably refused or never ran the action. `spent_usd` is counted usage, including uncertain outcomes.
- After a budget refusal, resend later (records nothing). Never a new key for an uncertain or dispatched action.

`usage.budget.<daily|weekly|monthly>`: `limit_usd`, `spent_usd` (six decimals), `remaining_usd`, `resets_at` (all `null` for no cap). Quotes carry the same as `spend.budget` plus `spend.amount_usd`, and `warnings` with `spend_budget_exceeded` or `spend_price_unavailable`.

## Limit order price bound

Market price = base asset USD price over quote asset USD price. A `sell` may be priced at most `max_deviation_bps` below it, a `buy` at most that far above. Better prices are never limited. Default 100 bps, max 300. Outside: `policy_price_deviation_exceeded` (403, `source.pointer` `/price`). No fresh USD price: `market_price_unavailable` (503). Judged at placement and again on timelock or approval release. Orders need `confidential: true` and `limit_order` in `actions`; `assets`, `limits`, `max_actions_per_hour`, budget, `timelock_ms`, `schedule`, `owner_approval` all apply.

## Timelock

`timelock_ms` delays `swap`, `limit_order`, `withdraw`, `transfer` and `shield`. Not delayed: limit-order cancels, deposits, native requests, owner intents. A delayed action returns `QUEUED` with `details.execute_after`. Owner cancels with `execution_cancel`. `usage.timelock.scheduled_count`; list with `GET /v1/agents/{agent_id}/executions/scheduled`.

## Schedule

| Field       | Description                                                                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| `mode`      | `only` (allowed inside windows) or `except` (paused inside windows)                                                         |
| `time_zone` | IANA zone, e.g. `Europe/Berlin`, `UTC`. DST follows the zone.                                                               |
| `windows`   | 1-28 of `{ days, start, end }`. `days` `mon`-`sun`; `start` inclusive, `end` exclusive local `HH:MM`, `end` may be `24:00`. |

A window with `end` earlier than `start` runs past midnight and belongs to its start day (`fri 22:00`-`02:00`). Judged when the action would run (after timelock, and again on release). Outside: `policy_schedule_denied` (403) with `meta.available_at`; nothing sent. Retrying with the same key returns the original action. Deposits, native requests and approval votes ignore the schedule.

## Freeze, archive, delete

| Intent           | Effect                                                                                                                                                                                                                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent_freeze`   | Emergency stop. Every allowed action, deposits included, fails `wallet_frozen`; denied actions get `policy_action_denied`. Cancels resting limit orders (unfilled part refunded). No cooldown. Cannot recall native `sign-intent` payloads already signed (publishable until their deadline, up to 96 hours for one paying only 1Click deposits). |
| `agent_unfreeze` | Resume. Own 10-minute cooldown.                                                                                                                                                                                                                                                                                                                   |
| `agent_archive`  | Hide. Freeze first or `pause_before_archive`. Funds stay.                                                                                                                                                                                                                                                                                         |
| `agent_restore`  | Restore archived. Unfreeze first or `unpause_before_restore`.                                                                                                                                                                                                                                                                                     |
| `agent_delete`   | Delete for good. See `owner-signing.md`.                                                                                                                                                                                                                                                                                                          |
