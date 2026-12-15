---
name: near-intents-agent-api
description: Builds on the NEAR Intents Agent API (api.agentsonintents.com), which gives each AI agent its own wallet under an owner-signed policy. Covers X-API-Key, grants (X-Grant-Token ngt_/ngs_, X-Grant-Proof, workload identity), generate-intent/submit-intent signing (nep366, nep413, eip712, webauthn), policies, USD budget, timelock, owner approval, deposit, swap, limit-orders, withdraw, transfer, shield, recover, native signing, /v1/status, UNCERTAIN, TEE receipts and @near-intents-agent-api/sdk. Use when building or debugging AI agent wallets on NEAR Intents.
---

# NEAR Intents Agent API

The Agent API gives each AI agent its own wallet (account) on NEAR Intents. A human owner signs one complete policy (what is allowed) and a grant (who may act). After that your backend moves funds alone with your partner API key plus a grant token, and every action is checked against the policy. The API runs in an attested Intel TDX VM, and every execution has a verifiable transparency-log proof.

It is an experimental, mainnet-only beta operated by NEAR Technologies Limited. There is no testnet: users may lose assets. Use a dedicated owner account and small amounts. Before the owner signs `agent_create`, show the Owner Terms, OutLayer's terms and the risk notice (`preview.summary` ends with it) and keep evidence of acceptance.

Related skills: `near-intents` (overview and routing), `near-intents-1click-api` (1Click quotes, deposits, its own limit orders), `near-intents-verifier-contract` (intents.near payloads), `near-intents-devkit`, `near-intents-market-makers`.

## Mental model

| Piece           | What it is                                                                                                                                                                                                                    |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner           | NEAR account or passkey (EVM only where `GET /v1/network` lists `evm` in `supported_owner_types`). Only the owner signs rules, grants, freeze, archive, delete. Keys can never change.                                        |
| Agent           | One wallet with its own NEAR Intents account, one policy, one USD budget. Status `PENDING`, `ACTIVE`, `ARCHIVED`, `DELETED`, `ABANDONED`.                                                                                     |
| Policy          | What any grant may do: `actions`, `assets`, `limits`, `max_actions_per_hour`, `destinations`, `budget`, `timelock_ms`, `schedule`, `limit_order`, `owner_approval`, `confidential`, `frozen`, `native`. Always sent complete. |
| Grant           | Who may act: a credential with a label and expiry (at most 365 days). No permissions of its own. Up to 50 live per agent; all share the one budget.                                                                           |
| Partner API key | Opaque string from https://partners.near-intents.org/, sent as `X-API-Key`. Backend only. Never moves funds alone.                                                                                                            |
| TEE             | API server, DB and TLS run in an attested TDX VM; funds stay in the agent's wallet on NEAR Intents.                                                                                                                           |

Policy decides what, grant decides who. Changing the policy never needs a new grant.

## Base URL, auth and headers

- Base URL: `https://api.agentsonintents.com` (SDK `DEFAULT_BASE_URL`). OpenAPI: `GET /openapi.json`.
- `X-API-Key`: every call except public `GET /v1/tokens`, `GET /v1/network`, `/openapi.json`, `/llms.txt`, `/v1/releases*`, `/tee/*`.
- `X-Grant-Token` (`ngt_…` token or `ngs_…` session) or `X-Grant-Proof` (never both): `swap`, `limit-orders` (place, cancel, cancel-all), `withdraw` (including dry previews), `transfer`, `shield`, `recover`, all `native/…`. Not for swap quotes, limit-order previews, `deposit` or reads.
- `Idempotency-Key` (8-128 of `A-Za-z0-9._:-`): required on live `swap`, live `limit-orders`, `withdraw` (also dry), `transfer`, `shield`, `deposit`, `recover`, `native/near/transfer`, `native/near/call`. Optional on `generate-intent`.
- Amounts are atomic-unit strings (`"1000000"` = 1 USDC). Assets are `asset_id`s from `GET /v1/tokens` (NEAR is `nep141:wrap.near`).

## Setup in three steps

1. Create a partner API key in the portal; set `NEAR_INTENTS_AGENT_API_KEY` and `NEAR_INTENTS_AGENT_API_URL=https://api.agentsonintents.com`. Check with `GET /v1/whoami`.
2. Owner signs twice: `agent_create` (policy) then `grant_issue` (grant token commitment).
3. Backend funds the agent (`deposit`, no grant) and runs actions under the grant, following each `correlation_id` with `GET /v1/status`.

## End-to-end flow with the SDK

`npm install @near-intents-agent-api/sdk` (Node.js 24+, current 0.9.3). The SDK holds the API key, so it runs on your backend. It has no wallet signers: `signWithWallet` below is your frontend wallet code (see `references/owner-signing.md`), reached through your own routes.

```typescript
import {
  createAgentApi,
  createGrantCredential,
  createIdempotencyKey,
  type Policy,
  type OwnerWallet,
  type StatusResponse,
} from "@near-intents-agent-api/sdk";

const api = createAgentApi({
  apiKey: process.env.NEAR_INTENTS_AGENT_API_KEY!,
  baseUrl: process.env.NEAR_INTENTS_AGENT_API_URL,
});

const pending = new Set([
  "PROCESSING",
  "QUEUED",
  "PENDING_DEPOSIT",
  "PENDING_APPROVAL",
  "UNCERTAIN",
]);
async function settled(correlationId: string): Promise<StatusResponse> {
  for (;;) {
    const status = await api.getStatus(correlationId, { waitMs: 30_000 });
    if (!pending.has(status.status)) return status;
  }
}

const USDC_BASE = "nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near";
const USDT_NEAR = "nep141:usdt.tether-token.near";

const owner: OwnerWallet = {
  type: "near",
  account_id: "alice.near",
  public_key: "ed25519:YOUR_FULL_ACCESS_KEY",
};
const policy: Policy = {
  frozen: false,
  actions: ["swap", "transfer", "withdraw"],
  confidential: true,
  owner_approval: false,
  assets: [USDC_BASE, USDT_NEAR],
  limits: { per_transaction: { [USDC_BASE]: "25000000", [USDT_NEAR]: "25000000" } },
  max_actions_per_hour: null,
  destinations: {
    mode: "only",
    list: [
      { action: "transfer", address: "alice.near", confidential: true },
      { action: "withdraw", chain: "near", address: "alice.near", memo: null },
    ],
  },
  budget: { daily_usd: "50", weekly_usd: null, monthly_usd: null },
  timelock_ms: 0,
};

const created = await api.generateIntent(
  { type: "agent_create", name: "Trading agent", external_user_id: "user-123", owner, policy },
  { idempotencyKey: createIdempotencyKey() },
);
await api.submitIntent({
  type: created.type,
  correlation_id: created.correlation_id,
  signed_data: await signWithWallet(created.intent),
});
if ((await settled(created.correlation_id)).status !== "SUCCESS")
  throw new Error("agent_create failed");
const agentId = created.agent_id;

const { token, commitment } = createGrantCredential();
await storeEncrypted(agentId, token);
const grant = await api.generateIntent({
  type: "grant_issue",
  agent_id: agentId,
  label: "Trading assistant",
  credential: commitment,
  expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
});
await api.submitIntent({
  type: grant.type,
  correlation_id: grant.correlation_id,
  signed_data: await signWithWallet(grant.intent),
});
await settled(grant.correlation_id);

const deposit = await api.deposit(agentId, { origin_asset: USDC_BASE, amount: "10000000" });
console.log("send USDC on Base to", deposit.details.deposit_address, deposit.details.memo);
await settled(deposit.correlation_id);

const assistant = api.forGrant(token);
const quote = await api.swap(agentId, {
  origin_asset: USDC_BASE,
  destination_asset: USDT_NEAR,
  amount: "5000000",
  dry: true,
});
if (quote.warnings.length > 0) throw new Error(quote.warnings.map((w) => w.code).join(","));

const swap = await assistant.swap(agentId, {
  origin_asset: USDC_BASE,
  destination_asset: USDT_NEAR,
  amount: "5000000",
  min_amount_out: "4900000",
});
const swapped = await settled(swap.correlation_id);
if (swapped.type === "swap") console.log(swapped.status, swapped.details.amount_out);

const transferKey = createIdempotencyKey();
const transfer = await assistant.transfer(
  agentId,
  { asset: USDT_NEAR, amount: "1000000", recipient: "alice.near" },
  { idempotencyKey: transferKey },
);
console.log((await settled(transfer.correlation_id)).status);

const withdrawal = await assistant.withdraw(agentId, {
  asset: USDT_NEAR,
  amount: "1000000",
  chain: "near",
  recipient: "alice.near",
});
console.log((await settled(withdrawal.correlation_id)).status);
```

Checks before acting: `GET /v1/agents/{id}/policy` must show `status: "APPLIED"` and `provider_policy_synced: true` (else `policy_not_ready`); `GET /v1/agents/{id}/balances` gives `balance_raw` and `available_raw`.

## Statuses

`PENDING_SIGNATURE`, `QUEUED` (timelock), `PENDING_APPROVAL` (owner vote), `PENDING_DEPOSIT`, `PROCESSING`, `UNCERTAIN` and `NEEDS_REVIEW` are not final. `SUCCESS`, `REFUNDED`, `FAILED` are final. For a limit order `SUCCESS` means funded and resting, not filled.

## Critical gotchas

- Confidential vs legacy public balance: the agent's account is its confidential balance (on `intents.far`). Every action and `deposit` uses it by default; `confidential: false` is refused with `public_balance_exit_only` except on `withdraw`, which pays from the legacy public balance. `unshield` is always refused. Empty a public balance with `shield` or a public `withdraw`. New policies must set `confidential: true`. Balances default to `source=confidential`.
- Never retry `UNCERTAIN` under a new `Idempotency-Key`: it may already have executed. Poll the same `correlation_id`. On network errors resend with the same key and body. `recover` only dispatches an `UNCERTAIN` execution proven never to have reached the wallet.
- `NEEDS_REVIEW`: stop polling, never retry; after resolution call `getStatus(id, { refresh: true })`. A swap below `min_amount_out` ends `NEEDS_REVIEW` (`amount_out_below_minimum`).
- Timelock: with `timelock_ms` > 0 actions return `QUEUED` with `details.execute_after`; the owner cancels with `execution_cancel`; at release grant, key and policy are re-checked (`authorization_stale`) and the budget is charged then.
- Owner approval: with `owner_approval: true` every money action waits as `PENDING_APPROVAL` until the owner signs an `approval_vote`; at most 100 waiting (`approval_backlog_full`).
- Budget and limit refusals of a run-now execution record nothing; `wallet_busy` is recorded and replays under its key: resend under a new key once the other action finishes. One money action per wallet at a time.
- Choose the wallet method from `intent.standard`, never from the intent type; sign `intent.payload` unchanged before `expires_at` (about 290 s consent, 600 s wallet requests).
- Policy changes: complete policy plus `expected_revision`; 10-minute cooldown (freeze exempt); wallet-rule changes are on-chain and pause actions until applied.
- Dry quotes never fail on account rules or balance: read `warnings` before executing. Withdrawal previews need a grant and a key and count toward 1,000 custody operations per 24 h.
- Deposit addresses: send only to `details.deposit_address` (never the `correlation_id`), with `details.memo`; refunds go to the agent itself.
- Native methods bypass budget, timelock, schedule and approval. Enable only what is needed.
- Deleting an agent destroys remaining balances (no sweep) and native-account funds.
- Branch on `errors[0].code` and `layer`, never on text; honor `meta.retryable`, `meta.available_at`, `Retry-After`.

## References

| File                                      | Read when                                                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `references/concepts.md`                  | Understanding pieces, lifecycle, checks order, gas, what to build                                        |
| `references/authentication.md`            | API key, headers, grant tokens, key rotation, public endpoints                                           |
| `references/sdk.md`                       | SDK client options, errors, idempotency, pagination, every method                                        |
| `references/owner-signing.md`             | generate/submit-intent, signing standards, owner accounts (`0s`), approval votes, deletion, owner errors |
| `references/policies-and-limits.md`       | Policy fields, destinations, per-asset limits, USD budget, timelock, schedule, cooldowns, freeze         |
| `references/grants.md`                    | Issuing, using, listing, revoking grants; partner-side revoke                                            |
| `references/workload-identity.md`         | OIDC and key-bound grants, token exchange, sessions, `X-Grant-Proof`                                     |
| `references/funding.md`                   | Deposit addresses, balances, refunds, shield                                                             |
| `references/executions.md`                | Swap, withdraw, transfer bodies, quotes, exact output, timelock queue, approvals, recover                |
| `references/limit-orders.md`              | Placing, previewing, following and cancelling limit orders                                               |
| `references/native-accounts.md`           | Agent's own NEAR/EVM/Solana keys, sign-intent, SIWS, Solana transfers                                    |
| `references/status-and-errors.md`         | Status values and fields, lookup by key, UNCERTAIN/NEEDS_REVIEW, full error code table                   |
| `references/network-and-quotas.md`        | `GET /v1/network`, `GET /v1/quotas`, limits, 429 handling, releases feed                                 |
| `references/tee-transparency-receipts.md` | TEE attestation, operation proofs, receipts and payment verification                                     |
| `references/endpoints.md`                 | Every endpoint with auth, params, bodies, responses and error codes                                      |
