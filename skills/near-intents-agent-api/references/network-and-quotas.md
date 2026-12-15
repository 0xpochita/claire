# Network status, quotas and rate limits

Source: https://docs.near-intents.org/integration/agent-api/network-and-quotas.md, https://docs.near-intents.org/integration/agent-api/authentication.md

| Endpoint          | Auth    | Returns                                                |
| ----------------- | ------- | ------------------------------------------------------ |
| `GET /v1/network` | none    | Network, supported owner types, health of dependencies |
| `GET /v1/quotas`  | API key | Effective limits and current usage                     |
| `GET /v1/whoami`  | API key | `{ api_key_id, tenant_id }`                            |

## Network status

`GET /v1/network` (`api.getNetwork()`) reads cached results of background probes that run about once a minute; it never calls a provider for you.

```json
{
  "network": "mainnet",
  "contract_id": "outlayer.near",
  "supported_owner_types": ["near", "passkey"],
  "status": {
    "overall": "operational",
    "checked_at": "2026-10-07T17:14:01.866Z",
    "components": [
      {
        "id": "one_click",
        "status": "operational",
        "reason": null,
        "affects": ["swap", "limit_order", "withdraw", "deposit"],
        "since": "2026-10-07T16:42:02.129Z",
        "checked_at": "2026-10-07T17:14:02.147Z"
      },
      {
        "id": "custody",
        "status": "operational",
        "reason": null,
        "affects": [
          "swap",
          "limit_order",
          "withdraw",
          "transfer",
          "shield",
          "unshield",
          "deposit",
          "owner_intents",
          "balances"
        ],
        "since": "2026-10-07T16:42:01.882Z",
        "checked_at": "2026-10-07T17:14:01.866Z"
      },
      {
        "id": "near",
        "status": "operational",
        "reason": null,
        "affects": ["owner_intents", "balances"],
        "since": "2026-10-07T16:42:01.866Z",
        "checked_at": "2026-10-07T17:14:02.017Z"
      }
    ]
  }
}
```

| Field                   | Description                                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `network`               | `mainnet`                                                                                                                           |
| `contract_id`           | `outlayer.near` (the wallet provider contract in the example)                                                                       |
| `supported_owner_types` | Owner types `agent_create` accepts. Default `near`, `passkey`; `evm` only where enabled. Others fail `owner_type_unsupported`.      |
| `status.overall`        | Worst component status: `down` > `degraded` > `unknown` > `operational`                                                             |
| `status.components[]`   | `id`, `status` (`operational`, `degraded`, `down`, `unknown`), `reason` (`null` when operational), `affects`, `since`, `checked_at` |

| Component   | What it is                                                | Affects                                      | Reasons                                                                          |
| ----------- | --------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------- |
| `one_click` | 1Click quotes and routing (a real dry quote is the probe) | `swap`, `limit_order`, `withdraw`, `deposit` | `quote_failing`, `quote_rejected`, `quote_rate_limited`, `quote_slow`            |
| `custody`   | The agent wallet service, incl. the API's circuit breaker | Every execution, `owner_intents`, `balances` | `breaker_open`, `health_failing`, `recovering`                                   |
| `near`      | NEAR network (latest block age, `intents.near` view)      | `owner_intents`, `balances`                  | `rpc_unreachable`, `block_stale`, `view_failing`, `block_delayed`, `rpc_syncing` |

A timed-out probe reports `probe_failed`. One failed probe reads `degraded`, two in a row `down`. Every component is `unknown` until its first probe.

The status is advisory: the API never refuses because of it. Read it after `route_unavailable` or `provider_unavailable`. If a needed component is down, wait and retry rather than changing the request. After a recorded `provider_unavailable` (no `meta.retryable`), wait for `one_click` `operational` and resend under a new key.

## Quotas

`GET /v1/quotas` (`api.getPartnerQuota()`):

```json
{
  "revision": 0,
  "overrides": {},
  "limits": { "daily_agents": 100, "requests_per_minute": 4000, "key_requests_per_minute": 1500 },
  "usage": { "agents_last_24_hours": 3, "requests_this_minute": 14 },
  "observed_at": "2026-10-07T17:14:01.866Z"
}
```

`overrides` lists operator changes for your account and `revision` counts them; `limits` is what applies now. Only agents per day and the two request rates are reported; the other limits below are not.

## Limits

| Limit                                                                                                                                                                                                            | Default                  | Over the limit                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| Requests per minute per partner account                                                                                                                                                                          | 4,000                    | `rate_limited` (429)                                                                    |
| Requests per minute per API key                                                                                                                                                                                  | 1,500                    | `rate_limited` (429)                                                                    |
| Agents created per rolling 24 hours (all keys)                                                                                                                                                                   | 100                      | `agent_creation_quota_exceeded` (429). Failed or deleted agents do not refund the slot. |
| Deposit addresses per agent per rolling 24 hours (all keys)                                                                                                                                                      | 100                      | `deposit_quota_exceeded` (429)                                                          |
| Live API keys                                                                                                                                                                                                    | 10                       | Partner portal refuses more (not enforced by the API)                                   |
| Live grants per agent                                                                                                                                                                                            | 50                       | `grant_limit_reached` (409)                                                             |
| Live sessions per federated grant                                                                                                                                                                                | 100                      | `grant_session_limit_reached` (429)                                                     |
| Concurrent `wait_ms` status waits per API key                                                                                                                                                                    | 10                       | Extra reads answer at once without waiting                                              |
| Ordinary policy changes per agent                                                                                                                                                                                | One per 10 minutes       | `policy_change_throttled` (429)                                                         |
| Unfreezes per agent                                                                                                                                                                                              | One per 10 minutes       | `agent_unfreeze_throttled` (429)                                                        |
| Custody operations per agent wallet per rolling 24 hours (transfers, swaps, limit-order placements and cancels, withdrawals, confidential moves, withdrawal previews; not quotes, limit-order previews or reads) | 1,000 (custody provider) | `provider_limit_reached` (429)                                                          |
| Request body size                                                                                                                                                                                                | 256 KiB                  |                                                                                         |
| Edge cap per client IP per 10 seconds                                                                                                                                                                            | (not stated)             | `rate_limited` (429), `Retry-After: 10`, no `available_at`                              |

The partner request limit, agent limit and deposit limit are shared by all keys. Request limits apply to every call needing a key (`/v1/network` and `/v1/tokens` need none). Every attempt counts against its key, refused ones too; only attempts within the key's allowance count against the partner.

## HTTP 429

| Code                            | Cause                                                                                                                                                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rate_limited`                  | Key or partner request rate, or the per-address edge limit                                                                                                                                                                                                                 |
| `agent_creation_quota_exceeded` | Daily agent limit                                                                                                                                                                                                                                                          |
| `deposit_quota_exceeded`        | Agent's daily deposit address limit                                                                                                                                                                                                                                        |
| `policy_change_throttled`       | 10-minute policy cooldown                                                                                                                                                                                                                                                  |
| `agent_unfreeze_throttled`      | 10-minute unfreeze cooldown                                                                                                                                                                                                                                                |
| `provider_limit_reached`        | Custody provider's daily operation quota for the wallet. If the provider does not say when it frees up, neither `available_at` nor `meta.retryable`. An execution's refusal is recorded: `available_at` and `Retry-After` but no `meta.retryable`; resend under a new key. |

These carry `errors[0].meta.retryable: true`, `errors[0].meta.available_at` and a `Retry-After` header (exceptions noted above). `provider_rate_limited` (429) comes from a service behind the API, has no `available_at`, always `Retry-After: 10`; with `meta.retryable` repeat with the same key, without it the refusal is recorded, so use a new key after the wait.

```typescript
import { AgentApiError } from "@near-intents-agent-api/sdk";

async function retryRead<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof AgentApiError) || error.status !== 429) throw error;
    const waitMs = error.availableAt
      ? Date.parse(error.availableAt) - Date.now()
      : (error.retryAfterSeconds ?? 10) * 1000;
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, waitMs)));
    return run();
  }
}

const policy = await retryRead(() => api.getPolicy(agentId));
```

Retry a 429 on a write with the same `Idempotency-Key` and body. Never switch to a new key to get past a limit.

## Releases feed (OpenAPI only)

`GET /v1/releases`, `GET /v1/releases/latest` and `GET /v1/releases/{version}` are public. Each release has `version`, `status` (`announced`, `active`, `retired`, `withdrawn`), `type` (`standard`, `security`), `announced_at`, `effective_at`, `notice_hours` (1-720), `changes` (1-20 strings), `breaking_changes`, `action_required`, `compose_hash`, `manifest_digest`, `revision`, `images` (`server`, `backup`, `attestation`, `edge` digests) and `expedite`. A release is announced at least `notice_hours` before it may run; read `changes`, `breaking_changes` and `action_required` before `effective_at`. Errors: `releases_unavailable`, `release_not_found`. See `endpoints.md`.
