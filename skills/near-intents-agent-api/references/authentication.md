# Authentication: partner API key, grant headers, idempotency

Source: https://docs.near-intents.org/integration/agent-api/authentication.md, https://docs.near-intents.org/integration/agent-api/concepts.md, https://docs.near-intents.org/integration/agent-api/quickstart/introduction.md

## At a glance

- Key: an opaque string created in the partner portal (https://partners.near-intents.org/), shown once, expires 365 days after creation.
- Header: `X-API-Key` on every call except the public endpoints. Agent actions add `X-Grant-Token`, or `X-Grant-Proof` for a key-bound grant.
- Lives on your backend only. Never in a browser, a mobile app or an AI model's prompt (same for grant tokens and session tokens).
- Limits: 1,500 requests per minute per key, 4,000 per partner, 100 new agents per 24 hours.

```bash
NEAR_INTENTS_AGENT_API_KEY=<your partner API key>
NEAR_INTENTS_AGENT_API_URL=https://api.agentsonintents.com
```

The SDK uses `https://api.agentsonintents.com` unless you pass `baseUrl`.

```typescript
import { createAgentApi } from "@near-intents-agent-api/sdk";

const api = createAgentApi({
  apiKey: process.env.NEAR_INTENTS_AGENT_API_KEY!,
  baseUrl: process.env.NEAR_INTENTS_AGENT_API_URL,
});
console.log(await api.whoami());
```

`GET /v1/whoami` returns `{ "api_key_id": "…", "tenant_id": "…" }`, never the key.

## Three credentials

None can replace another.

| Credential      | Header                                                                   | Who holds it                      | Says                                                                                         |
| --------------- | ------------------------------------------------------------------------ | --------------------------------- | -------------------------------------------------------------------------------------------- |
| Partner API key | `X-API-Key`                                                              | Your backend                      | Which partner is calling. One key works for all of your agents. Never moves funds by itself. |
| Grant token     | `X-Grant-Token` (`ngt_…`, or `ngs_…` session token of a federated grant) | Your backend creates and keeps it | Which owner-signed grant an action runs under                                                |
| Owner signature | Inside `signed_data` of `POST /v1/submit-intent`                         | The owner's wallet                | The owner agrees to an owner intent (create, policy change, grant, freeze, ...)              |

## What the key alone can and cannot do

With the key alone you can: create agents (up to quota), prepare owner requests and submit owner signatures, read agents, balances, policies, grants and statuses, get swap quotes and limit-order previews (`dry: true`), read limit orders, create deposit addresses, check quotas.

The key alone cannot: move an agent's funds out (swap, limit order, withdrawal or transfer need a grant), change policy or grants (needs owner signature), see or touch another partner's agents.

All agents belong to your partner account, not to the key that created them. Any of your keys can manage any of your agents.

## Headers

| Header            | Value                                                                                                             | Required on                                                                                                                                                                                                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `X-API-Key`       | Your partner API key                                                                                              | Every request except the public endpoints                                                                                                                                                                                                                                                       |
| `X-Grant-Token`   | `ngt_…` token of one owner grant, or `ngs_…` session token of a federated grant                                   | `swap`, `limit-orders` (placing, `…/cancel`, `…/cancel-all`), `withdraw` (including `dry: true` previews), `transfer`, `shield`, `recover`, every `native/…` route. Not needed for swap quotes, limit-order previews, `deposit` or any read.                                                    |
| `X-Grant-Proof`   | A JWT that a `public_key` grant's key signs for this one request. Sent instead of `X-Grant-Token`, never with it. | Same calls as `X-Grant-Token`                                                                                                                                                                                                                                                                   |
| `Idempotency-Key` | 8-128 characters of `A-Za-z0-9._:-`. One key per logical request.                                                 | Required on `swap`, live `limit-orders` placement, `withdraw` (including `dry: true` previews), `transfer`, `shield`, `deposit`, `recover`, `native/near/transfer`, `native/near/call`. Optional on `generate-intent`. Not needed for swap quotes, limit-order previews or limit-order cancels. |

JSON bodies use `Content-Type: application/json`, up to 256 KiB.

## Grant tokens

1. Backend creates a random token (`ngt_…`) and its SHA-256 commitment (`createGrantCredential()`).
2. Send only the commitment as `credential` in a `grant_issue` intent. Never send the token.
3. Owner signs the grant.
4. Send the token as `X-Grant-Token` on agent actions (`api.forGrant(token)` in the SDK).

A grant does not depend on the API key that created it, so a rotated key keeps using existing grant tokens. Federated grants (OIDC identity or public key) trade proofs for `ngs_…` session tokens at `POST /v1/agents/{agent_id}/grants/token`, or sign each request with `X-Grant-Proof`. The partner API key is still required on every call, including the exchange. See `workload-identity.md`.

## Key handling

- Opaque: do not check its prefix or format, do not parse it.
- Keys are created, listed and revoked only in the partner portal. The Agent API has no key endpoints.
- Rotation: create a new key, switch the backend, revoke the old one. Agents and grant tokens keep working. Revoking a key stops work sent through it that the API has not yet committed to the wallet; committed work cannot be recalled.
- Revocation timing: a revoked key stops new dispatches at once and every other request within 30 seconds.
- Expiry: 365 days after creation.
- Up to 10 live keys per partner.
- Portal outage: a key keeps the last answer the portal gave for it; a revocation made during the outage may not apply until the portal is back. A key the portal never answered for gets `503 key_verification_unavailable`: resend later.
- Retired keys (created before the partner portal) get `401 api_key_retired`, not retryable.

## Limits and quotas

Each key gets 1,500 requests per minute, the partner account 4,000. 100 agents per rolling 24 hours, 100 deposit addresses per agent per rolling 24 hours, 10 live keys, one policy change per agent per 10 minutes. Over a limit: `429` with `Retry-After`. Read limits with `GET /v1/quotas`. See `network-and-quotas.md`.

## Public endpoints (no key)

| Endpoint            | Returns                                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/tokens`    | Every asset agents can hold and trade: `asset_id`, `symbol`, `decimals`, `blockchain`, USD `price` (`null` when not current, never zero) |
| `GET /v1/network`   | Network, `supported_owner_types` (`near` and `passkey` by default; EVM not enabled by default) and live dependency status                |
| `GET /openapi.json` | The OpenAPI 3.1 document                                                                                                                 |
| `GET /llms.txt`     | Plain-text guide for AI models calling the API                                                                                           |

## Common errors

| Code                           | Status | What to do                                                                                |
| ------------------------------ | ------ | ----------------------------------------------------------------------------------------- |
| `invalid_api_key`              | 401    | Send a live key in `X-API-Key`. Revoked, expired, unknown key or stray whitespace.        |
| `api_key_retired`              | 401    | Key predates the partner portal. Create a new one. Not retryable.                         |
| `key_verification_unavailable` | 503    | Portal could not confirm the key. Resend later.                                           |
| `rate_limited`                 | 429    | Wait for `Retry-After`, then retry                                                        |
| `agent_grant_required`         | 403    | Send `X-Grant-Token` with a live grant's token, or `X-Grant-Proof` from a key-bound grant |
| `grant_proof_invalid`          | 401    | Sign a fresh proof for the live grant and this exact request                              |
| `idempotency_key_required`     | 400    | Send an `Idempotency-Key` stable for this logical request                                 |
| `idempotency_conflict`         | 409    | Key used with a different body. Reuse the original body, or a new key for a new request.  |
| `grant_credential_reused`      | 409    | Create a new grant token for every grant                                                  |
| `grant_limit_reached`          | 409    | Agent already has 50 live grants. Revoke one.                                             |

Full table: `status-and-errors.md`.
