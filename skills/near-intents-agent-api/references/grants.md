# Grants

Source: https://docs.near-intents.org/integration/agent-api/grants.md, https://docs.near-intents.org/integration/agent-api/quickstart/issue-a-grant.md

A grant says who may act for an agent. It carries no permissions of its own: what any grantee may do is the agent's policy, shared by every grant, including one shared USD budget.

- Token: `ngt_` plus 32 random bytes base64url, created by your backend, sent as `X-Grant-Token`. The API never sees it at issue time and never returns it.
- Commitment: SHA-256 hex of the token. The only part the owner signs and the API stores.
- One owner signature to issue, one to revoke.
- `label`: 1-64 characters (printable ASCII), shown to the owner and on every action. `expires_at`: required, at most 365 days ahead.
- 50 live grants per agent. Use one per user session, assistant or bot.
- Store the token encrypted on your backend. Never in a browser, mobile app or model prompt (same for `ngs_…` session tokens).
- Changing the policy never needs a new grant; issuing or revoking a grant never changes a rule.

## Credential kinds

| `credential`                       | `credential_type` | The workload sends                                                                     |
| ---------------------------------- | ----------------- | -------------------------------------------------------------------------------------- |
| SHA-256 hex of an `ngt_…` token    | `token`           | The token, as `X-Grant-Token`                                                          |
| `{ type: "oidc", issuer, claims }` | `oidc`            | An `ngs_…` session token as `X-Grant-Token`, after trading its platform identity token |
| `{ type: "public_key", jwk }`      | `public_key`      | An `ngs_…` session token, or a per-request proof as `X-Grant-Proof`                    |

See `workload-identity.md` for the federated kinds.

## Issue a grant

```typescript
import { createGrantCredential } from "@near-intents-agent-api/sdk";

const { token, commitment } = createGrantCredential();

const generated = await api.generateIntent({
  type: "grant_issue",
  agent_id: agentId,
  label: "Support assistant",
  credential: commitment,
  expires_at: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
});

const signedData = await signWithWallet(generated.intent);
await api.submitIntent({
  type: "grant_issue",
  correlation_id: generated.correlation_id,
  signed_data: signedData,
});

const status = await api.getStatus(generated.correlation_id, { waitMs: 30_000 });
if (status.type === "grant_issue" && status.status === "SUCCESS") {
  console.log(status.details.grant?.grant_id);
}
```

Without the SDK:

```typescript
import { createHash, randomBytes } from "node:crypto";

const token = `ngt_${randomBytes(32).toString("base64url")}`;
const commitment = createHash("sha256").update(token, "utf8").digest("hex");
```

```bash
curl -X POST "$NEAR_INTENTS_AGENT_API_URL/v1/generate-intent" \
  -H "X-API-Key: $NEAR_INTENTS_AGENT_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: grant-user-123-assistant-1" \
  -d '{ "type": "grant_issue", "agent_id": "'"$AGENT_ID"'", "label": "Support assistant", "credential": "'"$COMMITMENT"'", "expires_at": "2027-01-01T00:00:00Z" }'
```

- The agent must be `ACTIVE` (`agent_not_bound` otherwise).
- A NEAR owner signs grants as `nep413` (consent message, about 290 s window).
- Never reuse a token: `grant_credential_reused`.
- On `SUCCESS`, `details.grant` holds the new grant incl. `grant_id` and `expires_at`. Save `grant_id` with the token: needed to revoke.

## Use a grant

Send `X-Grant-Token` (or `X-Grant-Proof` for a `public_key` grant, never both) on `swap`, limit orders (place, cancel, cancel-all), `withdraw` (incl. `dry: true` preview), `transfer`, `shield`, `recover` and the `native/…` routes. Every call also sends `X-API-Key`. Deposit addresses, swap quotes, limit-order previews and reads need only the API key.

```typescript
const assistant = api.forGrant(token);
const swap = await assistant.swap(agentId, {
  origin_asset: "nep141:wrap.near",
  destination_asset: "nep141:usdt.tether-token.near",
  amount: "1000000000000000000000000",
});
```

- Every status carries `grant: { id, label }` (`null` for owner-signed work and deposit addresses).
- Idempotency keys are scoped to the grant: the same key under two grants is two separate actions.
- A new partner API key keeps using existing grant tokens. Revoking an API key stops work sent through it that has not reached its dispatch commitment.

### When a grant stops working

| Cause                                                                               | What you see                                                                        |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| No token or proof, wrong token, expired or revoked grant, session whose grant ended | `agent_grant_required` (403). Refused `X-Grant-Proof`: `grant_proof_invalid` (401). |
| Grant issued for a different agent wallet than the one now serving the agent        | `grant_wallet_mismatch` (409)                                                       |
| Grant, owner authority or policy changed after admission and before running         | `authorization_stale` (409); the action did not run                                 |

Expired grants are not renewed. Issue a new one with a new token. Lost tokens cannot be recovered: issue a new grant and revoke the old one.

## List grants

`GET /v1/agents/{agent_id}/grants` (`api.listGrants(agentId)`, plain array): every grant including revoked and expired, newest first.

| Field                          | Description                                        |
| ------------------------------ | -------------------------------------------------- |
| `grant_id`                     | Use it to revoke                                   |
| `label`                        | Owner-signed name                                  |
| `issued_at`, `expires_at`      | Start and end                                      |
| `credential_type`              | `token`, `oidc` or `public_key`                    |
| `revoked_at`, `revoked_reason` | Set once revoked, else `null`                      |
| `owner_message`                | Exact message the owner signed, incl. `credential` |

## Revoke a grant

```typescript
const revoke = await api.generateIntent({
  type: "grant_revoke",
  agent_id: agentId,
  grant_id: grantId,
});
const signedData = await signWithWallet(revoke.intent);
await api.submitIntent({
  type: "grant_revoke",
  correlation_id: revoke.correlation_id,
  signed_data: signedData,
});
const done = await api.getStatus(revoke.correlation_id, { waitMs: 30_000 });
if (done.type === "grant_revoke") console.log(done.details.committed_correlation_ids);
```

Only that grant stops. Status `details` on `SUCCESS`:

| Field                       | Description                                                                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `grant_id`                  | The revoked grant                                                                                                                                        |
| `committed_correlation_ids` | Actions already past their dispatch commitment. Cannot be recalled. Follow each with `GET /v1/status`.                                                   |
| `committed_cancellations`   | Limit-order cancels made with the grant that may still reach the provider: `{ order_id, committed_at }` (`order_id` `null` for cancel-all). At most 100. |
| `committed_truncated`       | `true` when more exist than listed. The action list holds the oldest 100 not yet settled.                                                                |

Anything not yet committed is refused: new calls get `agent_grant_required` (`grant_proof_invalid` for a proof); a timelocked action fails with `authorization_stale` when due. To stop one queued action but keep the grant, the owner signs `execution_cancel`.

## Partner-side revoke (OpenAPI only)

The OpenAPI documents two API-key-only revoke routes that need no owner signature (grants are API records; revoking only removes authority, issuing still needs the owner):

- `POST /v1/agents/{agent_id}/grants/{grant_id}/revoke`: `200 { grant, committed_correlation_ids, committed_cancellations, committed_truncated }`. Already revoked or expired answers 200 unchanged. Errors `agent_not_found`, `agent_deleted` (409), `grant_not_found`.
- `POST /v1/agents/{agent_id}/grants/revoke`: revokes every live grant in one transaction; `200 { data: GrantView[], committed_correlation_ids, committed_cancellations, committed_truncated }`.

`revoked_reason` reads `partner_revoked` (an owner's `grant_revoke` reads `owner_revoked`). New requests are refused at once. Committed operations still complete, except one waiting for owner approval with no vote recorded, which fails with `authorization_stale`. Works on archived agents. Any partner API key can revoke any grant of any of the partner's agents: keep the key out of workloads and CI and treat it as the emergency stop. Freezing remains an owner intent. The guides do not mention these routes.

## First grant inside agent_create (OpenAPI only)

`agent_create` accepts an optional `grant: { label, credential, expires_at }`; the same owner signature then also authorizes the first grant. The `agent_create` status `details` carry `grant` (`{ grant_id, label, credential_type }` or `null`) and `grant_install` (`installed`, `refused:grant_credential_reused`, `refused:grant_expired`, or `null`). Such a grant's `issued_via` is `{ type: "agent_create", transaction_hash, policy_revision: 1, policy_commitment }`. The quickstart still uses a separate `grant_issue`.

## Containment view

`GET /v1/agents/{agent_id}/containment` (`api.getContainment`) reports the agent's API enforcement state and open work (grants and operations, paginated by `grants_cursor` and `operations_cursor`). See `endpoints.md`.

## Errors

| Code                       | Status | Meaning                                                                 |
| -------------------------- | ------ | ----------------------------------------------------------------------- |
| `grant_limit_reached`      | 409    | 50 live grants. Revoke one.                                             |
| `grant_credential_reused`  | 409    | Token already backs another grant (token grants only)                   |
| `grant_credential_invalid` | 400    | Federated credential the API could never accept, refused before signing |
| `grant_expiry_invalid`     | 409    | `expires_at` in the past or more than 365 days ahead                    |
| `grant_not_found`          | 404    | Grant does not exist or is already revoked                              |
| `agent_not_bound`          | 409    | Agent not `ACTIVE` yet                                                  |
