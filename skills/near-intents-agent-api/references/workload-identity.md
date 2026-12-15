# Workload identity (federated grants)

Source: https://docs.near-intents.org/integration/agent-api/workload-identity.md, https://docs.near-intents.org/integration/agent-api/grants.md, https://docs.near-intents.org/integration/agent-api/sdk.md

Instead of a long-lived `ngt_…` bearer token, the owner signs a workload's identity into the grant. The workload proves who it is, trades the proof for a short-lived `ngs_…` session token (or signs every request), and acts as before. SDK support (`exchangeGrantToken`, `forGrantSession`, `forGrantProof`, key helpers) is in SDK 0.9.2+. Your partner API key is still required on every call, the exchange included; give each workload its own key.

## Choose a credential

| `credential`                       | Workload holds                                                 | Sends                                                      | Use for                                                                              |
| ---------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| SHA-256 hex of an `ngt_…` token    | The token, for the grant's lifetime                            | Token as `X-Grant-Token`                                   | Quick start, backend that keeps secrets                                              |
| `{ type: "oidc", issuer, claims }` | Nothing; platform issues short-lived identity tokens           | `ngs_…` as `X-Grant-Token`                                 | GitHub Actions, GitLab CI, Google Cloud, AWS, Kubernetes, Microsoft Entra ID, Vercel |
| `{ type: "public_key", jwk }`      | A private key that never leaves it (file, TPM, HSM, cloud KMS) | `ngs_…` as `X-Grant-Token`, or per-request `X-Grant-Proof` | Self-hosted servers, VPS, bare metal, laptops                                        |

- Proof per request: no bearer token exists anywhere; each proof works once.
- Session: one signature covers 15 minutes; better for slow or billed signers (cloud KMS).
- Same label, expiry, 50-grant limit, revocation and policy as any grant. Idempotency keys are scoped to the grant, not the token or session. Grant views report `credential_type`.

## Flow

1. Owner signs a `grant_issue` whose `credential` names the identity (for `oidc`: issuer, audience the API fills in, pinned claims; for `public_key`: the key).
2. Workload gets an identity token for exactly the grant's audience, or signs an assertion with its key (JWTs living minutes).
3. `POST /v1/agents/{agent_id}/grants/token` verifies signature, issuer, audience, lifetime, matches pinned claims to a live grant, returns `ngs_…`.
4. Workload sends it as `X-Grant-Token` and exchanges again shortly before `expires_at`.

## Issue a federated grant

```typescript
const generated = await api.generateIntent({
  type: "grant_issue",
  agent_id: agentId,
  label: "Deploy bot",
  credential: {
    type: "oidc",
    issuer: "https://token.actions.githubusercontent.com",
    claims: { repository_owner_id: "1234567", repository_id: "7654321", environment: "production" },
  },
  expires_at: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
});
```

- Show `preview.summary`: it names the issuer URL, pinned claims, a signed audience (Entra ID only) and each signed issuer key thumbprint.
- Keep `details.grant.grant_id` from the `SUCCESS` status (key-bound workloads sign it into every proof).
- Claim names and values are printable ASCII.
- A credential that could never exchange (untrusted issuer, missing required claims, weak key) is refused at `generate-intent` with `grant_credential_invalid` (400); `submit-intent` checks again.
- `owner_message.credential` on the grant holds exactly what was signed. Revoke with `grant_revoke`.

## OIDC issuers

The trusted issuer list is part of the attested server; no request adds one. Other issuers work only with owner-signed keys (`jwks`).

| Platform                                               | `issuer`                                                                                         | Must pin                                                              | And one of                                               | Longest lifetime |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------------------------- | ---------------- |
| GitHub Actions                                         | `https://token.actions.githubusercontent.com`                                                    | `repository_owner_id`, `repository_id`                                | `ref`, `environment`, `job_workflow_ref`, `workflow_ref` | 1 hour           |
| GitLab CI (gitlab.com)                                 | `https://gitlab.com`                                                                             | `namespace_id`, `project_id`, and `ref_type` whenever `ref` is pinned | `ref`, `environment`, `ci_config_ref_uri`                | 1 day            |
| Google Cloud                                           | `https://accounts.google.com`                                                                    | `sub` (service account unique id)                                     | None                                                     | 1 hour           |
| AWS IAM (outbound identity federation)                 | `https://<uuid>.tokens.sts.global.api.aws`                                                       | `sub` (role ARN)                                                      | None                                                     | 1 hour           |
| Amazon EKS                                             | `https://oidc.eks.<region>.amazonaws.com/id/<id>` or `https://oidc-eks.<region>.api.aws/id/<id>` | `sub`, `/kubernetes.io/serviceaccount/uid`                            | None                                                     | 1 day            |
| GKE                                                    | `https://container.googleapis.com/v1/projects/<p>/locations/<l>/clusters/<c>`                    | `sub`, `/kubernetes.io/serviceaccount/uid`                            | None                                                     | 1 day            |
| AKS                                                    | `https://<region>.oic.prod-aks.azure.com/<tenant>/<cluster>/`                                    | `sub`, `/kubernetes.io/serviceaccount/uid`                            | None                                                     | 1 day            |
| Microsoft Entra ID                                     | `https://login.microsoftonline.com/<tenant>/v2.0` or `https://sts.windows.net/<tenant>/`         | `oid`                                                                 | None                                                     | 1 day            |
| Vercel                                                 | `https://oidc.vercel.com/<team_slug>`                                                            | `owner_id`, `project_id`                                              | `environment`                                            | 12 hours         |
| Any other `https` issuer (e.g. self-hosted Kubernetes) | Any `https` issuer                                                                               | `sub` (cluster: also `/kubernetes.io/serviceaccount/uid`)             | None                                                     | 1 day            |

The docs state that no platform has been tested live; not yet confirmed: the GKE key host, the EKS dual-stack key host, GitHub's token lifetime and Entra managed identity token lifetime. A wrong host fails closed with `issuer_unavailable`.

### Pinning claims

- Pin immutable ids, never names.
- `claims`: 1-16 entries, each a printable-ASCII string compared exactly. Numbers or booleans compare as JSON text (`4242`, `true`).
- Plain name = top-level claim. JSON Pointer (RFC 6901), at most four levels, for nested: `/kubernetes.io/serviceaccount/uid`. `~1` stands for `/` (AWS account: `/https:~1~1sts.amazonaws.com~1/aws_account`).
- Missing claims or array/object values never match. All pinned claims must match.
- `iss`, `aud`, `exp`, `nbf`, `iat`, `jti` cannot be pinned.
- GitHub/GitLab: also pin a branch, environment or workflow; prefer `environment` with protection rules. GitLab `ref` needs `ref_type` (`branch` or `tag`); GitHub `ref` is the full ref (`refs/heads/main`).

Token requirements: signed by an issuer key (or owner-signed key; `none` and HMAC never verify), `iss` = issuer, `aud` = grant audience, `iat` and `exp` present, lifetime within the table, current with 30 s skew, every pinned claim matches. A token may be exchanged more than once while it lives.

### Audience

`{API URL}/v1/agents/{agent_id}`, e.g. `https://api.agentsonintents.com/v1/agents/<agent_id>`.

- In the grant: leave `audience` out (the API fills it in; explicit audience is refused with `grant_credential_invalid`), except Microsoft Entra ID, which must name it.
- In the workload: request the identity token for exactly this audience. `oidcGrantAudience(DEFAULT_BASE_URL, agentId)` builds it.
- It is the URL the API publishes as `servers[0]` in its OpenAPI document. Aliases do not match. If the public URL changes, every OIDC grant must be reissued.

### Platform setup

GitHub Actions: job needs `permissions: id-token: write` and an `environment`. Read numeric ids from `GET https://api.github.com/repos/{owner}/{repo}` (`owner.id`, `id`).

```typescript
import { createAgentApi, DEFAULT_BASE_URL, oidcGrantAudience } from "@near-intents-agent-api/sdk";

const agentId = process.env.AGENT_ID!;
const api = createAgentApi({ apiKey: process.env.NEAR_INTENTS_AGENT_API_KEY! });

async function githubIdentityToken(audience: string): Promise<string> {
  const url = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL!);
  url.searchParams.set("audience", audience);
  const response = await fetch(url, {
    headers: { Authorization: `bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` },
  });
  if (!response.ok) throw new Error(`GitHub refused the identity token: ${response.status}`);
  return ((await response.json()) as { value: string }).value;
}

const bot = api.forGrantSession(agentId, {
  subjectToken: () => githubIdentityToken(oidcGrantAudience(DEFAULT_BASE_URL, agentId)),
});
await bot.transfer(agentId, { asset: "nep141:wrap.near", amount: "1", recipient: "bob.near" });
```

GitLab CI: declare `id_tokens: NEAR_INTENTS_ID_TOKEN: aud: https://api.agentsonintents.com/v1/agents/<agent_id>`. Pin `namespace_id`, `project_id` and one of `ref` (with `ref_type`), `environment`, `ci_config_ref_uri`. A GitLab ID token lives for the job timeout (five minutes default); over a day cannot exchange.

Google Cloud: metadata server `http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=https://api.agentsonintents.com/v1/agents/$AGENT_ID&format=full` with header `Metadata-Flavor: Google`. Pin `sub` = service account unique id (`gcloud iam service-accounts describe <email> --format='value(uniqueId)'`). Pinning `email` alone is refused.

AWS: enable outbound identity federation in IAM account settings, then `aws sts get-web-identity-token --region us-east-1 --audience "https://api.agentsonintents.com/v1/agents/$AGENT_ID" --signing-algorithm RS256 --duration-seconds 900`. Grant: `{ "type": "oidc", "issuer": "https://<uuid>.tokens.sts.global.api.aws", "claims": { "sub": "arn:aws:iam::123456789012:role/agent" } }`. A role deleted and recreated with the same name matches: revoke the grant when you delete the role.

Kubernetes: projected `serviceAccountToken` with `audience: https://api.agentsonintents.com/v1/agents/<agent_id>`, `expirationSeconds` at most 86400. Read the file before each exchange (kubelet rotates it). Pin `sub` (`system:serviceaccount:<namespace>:<name>`) and `/kubernetes.io/serviceaccount/uid` (`kubectl get serviceaccount <name> -o jsonpath='{.metadata.uid}'`). Issuer: EKS `aws eks describe-cluster --name <cluster> --query cluster.identity.oidc.issuer`; GKE `gcloud container clusters describe <cluster> --location <l> --format 'value(selfLink)'` prefixed with `https://container.googleapis.com/v1/`; AKS `az aks show -n <cluster> -g <group> --query oidcIssuerProfile.issuerUrl`.

Self-hosted clusters: owner signs the public keys into the grant (`kubectl get --raw /openid/v1/jwks`), `issuer` = `--service-account-issuer`:

```json
{
  "type": "oidc",
  "issuer": "https://kubernetes.example.internal",
  "claims": {
    "sub": "system:serviceaccount:agents:trader",
    "/kubernetes.io/serviceaccount/uid": "2b1c…"
  },
  "jwks": { "keys": [{ "kty": "RSA", "kid": "…", "n": "…", "e": "AQAB" }] }
}
```

Up to four keys (RSA at least 2048 bits, P-256, P-384, Ed25519), public members only, each with its `kid`. Signed keys are frozen: on rotation or leak, revoke and reissue. Keys cannot be signed for issuers on vendor domains (GitHub, GitLab, Google, AWS, Azure, Microsoft, Vercel, Terraform).

Microsoft Entra ID: create a dedicated app registration with an Application ID URI (e.g. `api://near-intents-agents`). Workload gets a token from its managed identity endpoint (`http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=api://near-intents-agents`, header `Metadata:true`).

| Token                                 | `issuer`                                          | `audience`                                                                        |
| ------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| v1.0 (default)                        | `https://sts.windows.net/<tenant>/`               | Application ID URI (`api://…`) or client id, whatever was requested as `resource` |
| v2.0 (`accessTokenAcceptedVersion` 2) | `https://login.microsoftonline.com/<tenant>/v2.0` | Always the client id                                                              |

```json
{
  "type": "oidc",
  "issuer": "https://sts.windows.net/<tenant>/",
  "audience": "api://near-intents-agents",
  "claims": { "oid": "<the identity's object id>", "idtyp": "app" }
}
```

Add the `idtyp` optional claim to access tokens so the grant can pin `"idtyp": "app"` (app-only tokens; users can never match).

Vercel: `getVercelOidcToken({ audience: \`https://api.agentsonintents.com/v1/agents/${agentId}\` })`from`@vercel/oidc`. Grant: `{ "type": "oidc", "issuer": "https://oidc.vercel.com/<team_slug>", "claims": { "owner_id": "team_…", "project_id": "prj_…", "environment": "production" } }`.

## Key-bound grants

Generate an Ed25519 (`{ "kty": "OKP", "crv": "Ed25519", "x": "…" }`) or P-256 (`{ "kty": "EC", "crv": "P-256", "x": "…", "y": "…" }`) key on the workload; the owner signs the public JWK. Private members (`d`) and other curves are refused.

```typescript
import { createWorkloadKey, localJwkSigner } from "@near-intents-agent-api/sdk";

const { privateJwk, publicJwk } = createWorkloadKey("Ed25519");

const generated = await api.generateIntent({
  type: "grant_issue",
  agent_id: agentId,
  label: "Trading server",
  credential: { type: "public_key", jwk: publicJwk },
  expires_at: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
});

const signer = localJwkSigner(privateJwk);
```

A signer is `{ publicJwk, sign(signingInput) }`: receives the JWS signing input as UTF-8 bytes, returns the raw 64-byte signature (Ed25519 over the bytes; P-256 ECDSA over SHA-256 as `r || s`, not DER).

Key assertion (RFC 7523) for the exchange:

| Claim        | Value                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------- |
| header `alg` | `EdDSA` or `ES256`                                                                             |
| `iss`, `sub` | RFC 9278 thumbprint URI: `urn:ietf:params:oauth:jwk-thumbprint:sha-256:` + RFC 7638 thumbprint |
| `aud`        | `{API URL}/v1/agents/{agent_id}/grants/token`                                                  |
| `iat`, `exp` | `exp` at most 5 minutes after `iat`                                                            |
| `jti`        | Unique, 16-256 characters; each assertion exchanges once                                       |

```typescript
import { calculateJwkThumbprintUri, importJWK, SignJWT } from "jose";

const iss = await calculateJwkThumbprintUri(publicJwk);
const assertion = await new SignJWT({ jti: crypto.randomUUID() })
  .setProtectedHeader({ alg: "EdDSA" })
  .setIssuer(iss)
  .setSubject(iss)
  .setAudience(`https://api.agentsonintents.com/v1/agents/${agentId}/grants/token`)
  .setIssuedAt()
  .setExpirationTime("2m")
  .sign(await importJWK(privateJwk, "EdDSA"));
```

## Exchange: `POST /v1/agents/{agent_id}/grants/token`

Headers: `X-API-Key`. Body (RFC 8693 as JSON):

```json
{
  "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
  "subject_token": "<JWT>",
  "subject_token_type": "urn:ietf:params:oauth:token-type:jwt"
}
```

| Field                | Description                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| `subject_token`      | Identity token or key assertion, compact JWT, at most 16,384 characters                         |
| `subject_token_type` | `urn:ietf:params:oauth:token-type:jwt` (default) or `urn:ietf:params:oauth:token-type:id_token` |
| `grant_id`           | Optional; only when several live grants accept the token (`grant_ambiguous`)                    |

Response:

```json
{
  "access_token": "ngs_…",
  "issued_token_type": "urn:ietf:params:oauth:token-type:access_token",
  "token_type": "N_A",
  "expires_in": 900,
  "expires_at": "2026-10-31T12:15:00.000Z",
  "grant_id": "…",
  "label": "Deploy bot"
}
```

`token_type` is always `N_A`: the token goes in `X-Grant-Token`, not `Authorization`.

```typescript
const session = await api.exchangeGrantToken(agentId, { subject_token: subjectToken });
const bot = api.forGrant(session.access_token);
```

## Sessions

- `ngs_` + 32 random bytes; the API stores only its SHA-256.
- 15 minutes by default, at most 60, never past the grant's expiry.
- Every request re-reads the grant: revocation, owner change or expiry ends all sessions at once. Work past its dispatch commitment cannot be recalled.
- At most 100 live sessions per grant: `grant_session_limit_reached` (429, retry at `meta.available_at`). Reuse sessions.

`forGrantSession` behavior: exchanges on first delegated call; background refresh from `refreshBeforeSeconds` (60) before end, never before mid-life, retrying until 5 s before end; 5 s wait after a failure; only an ended session blocks; concurrent calls share one exchange; a session refused with `agent_grant_required` (401 or 403) is dropped and the call throws without retry. Keep one client per grant (a client per invocation burns the 100 sessions). `baseUrl` must equal `servers[0]` (`https://api.agentsonintents.com` on the hosted API).

```typescript
const bot = api.forGrantSession(agentId, { signer: localJwkSigner(privateJwk) });
await bot.transfer(agentId, { asset: "nep141:wrap.near", amount: "1", recipient: "bob.near" });
```

Renewal: issue the same credential again. Grants binding the same credential are one identity; an exchange opens its session on the longest-living one. `grant_credential_reused` does not apply to federated credentials. Overlapping grants accepting one token need `grant_id` or get `grant_ambiguous`. A renewal is a new grant: retry unresolved requests under the grant that sent them.

## Sign every request (`X-Grant-Proof`)

A `public_key` grant can send `X-Grant-Proof` instead of `X-Grant-Token` on any grant-gated endpoint. `X-API-Key` still required. Sending both: `validation_failed` (400, pointer `/header/x-grant-proof`). Neither: `agent_grant_required`. Every attempt signs a new proof (new `jti`) with the same grant ID and `Idempotency-Key`; the `jti` is spent before the operation runs. `recover` uses the original grant ID.

```typescript
const strict = api.forGrantProof({ grantId, signer });
await strict.transfer(agentId, { asset: "nep141:wrap.near", amount: "1", recipient: "bob.near" });
```

| Proof claim       | Value                                                                                                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| header `alg`      | `EdDSA` or `ES256`                                                                                                                                                          |
| `iss`, `sub`      | Key thumbprint URI                                                                                                                                                          |
| `grant_id`        | Live `public_key` grant binding this key; fixed on retries                                                                                                                  |
| `aud`             | Request URL without query or fragment, the API's configured URL plus path (e.g. `https://api.agentsonintents.com/v1/agents/{agent_id}/transfer`), never the incoming `Host` |
| `htm`             | Uppercase method                                                                                                                                                            |
| `body_sha256`     | Lowercase hex SHA-256 of the exact body bytes (zero bytes if none)                                                                                                          |
| `idempotency_key` | Exactly as sent; omit when none                                                                                                                                             |
| `iat`, `exp`      | `exp` at most 5 minutes after `iat` (SDK uses one minute); 30 s skew                                                                                                        |
| `jti`             | 16-256 characters, spent on first use                                                                                                                                       |

Malformed path, query, body or key is rejected before the proof is spent; a missing required `Idempotency-Key` after.

```typescript
import { createGrantProof } from "@near-intents-agent-api/sdk";

const url = `https://api.agentsonintents.com/v1/agents/${agentId}/transfer`;
const body = JSON.stringify({ asset: "nep141:wrap.near", amount: "1", recipient: "bob.near" });
const idempotencyKey = "transfer-bot-1";

await fetch(url, {
  method: "POST",
  headers: {
    "X-API-Key": process.env.NEAR_INTENTS_AGENT_API_KEY!,
    "X-Grant-Proof": await createGrantProof(signer, {
      grantId,
      method: "POST",
      url,
      body,
      idempotencyKey,
    }),
    "Idempotency-Key": idempotencyKey,
    "Content-Type": "application/json",
  },
  body,
});
```

### Cloud KMS signer

Key purpose `ASYMMETRIC_SIGN`, algorithm `EC_SIGN_P256_SHA256`. Read the PEM public key once and convert to JWK; KMS takes the SHA-256 digest; KMS returns DER, which must become raw 64-byte `r || s`.

```typescript
import { createHash, createPublicKey } from "node:crypto";
import { KeyManagementServiceClient } from "@google-cloud/kms";
import type { GrantPublicKeyJwk, WorkloadSigner } from "@near-intents-agent-api/sdk";

const kms = new KeyManagementServiceClient();
const name = "projects/<p>/locations/<l>/keyRings/<r>/cryptoKeys/<k>/cryptoKeyVersions/1";

const [{ pem }] = await kms.getPublicKey({ name });
const { kty, crv, x, y } = createPublicKey(pem!).export({ format: "jwk" });
const publicJwk = { kty, crv, x, y } as GrantPublicKeyJwk;

function derToJoseSignature(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30) throw new Error("not a DER ECDSA signature");
  const raw = new Uint8Array(64);
  let offset = 2;
  for (const half of [0, 32]) {
    if (der[offset] !== 0x02) throw new Error("not a DER ECDSA signature");
    const length = der[offset + 1] ?? 0;
    let value = der.subarray(offset + 2, offset + 2 + length);
    offset += 2 + length;
    while (value.length > 32 && value[0] === 0) value = value.subarray(1);
    if (value.length > 32) throw new Error("not a P-256 signature");
    raw.set(value, half + 32 - value.length);
  }
  return raw;
}

const signer: WorkloadSigner = {
  publicJwk,
  async sign(signingInput) {
    const [{ signature }] = await kms.asymmetricSign({
      name,
      digest: { sha256: createHash("sha256").update(signingInput).digest() },
    });
    return derToJoseSignature(signature as Uint8Array);
  },
};
```

Each `asymmetricSign` is a billed network call; prefer a session at high rates. The same shape works for AWS KMS (`Sign` with `ECDSA_SHA_256`, also DER).

## Errors

| Code                          | Status | Meaning                                                                                                                                                                                                                       |
| ----------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `subject_token_invalid`       | 401    | Subject token refused (signature, issuer, audience, lifetime, format, no live grant names it, assertion already exchanged). Get a fresh token or new assertion. Missing fields: `validation_failed` (400).                    |
| `grant_proof_invalid`         | 401    | Proof invalid or `jti` spent. Sign a fresh proof.                                                                                                                                                                             |
| `agent_grant_required`        | 403    | Neither grant header sent. At the exchange: token verified against a grant naming its issuer, but no live grant accepts its claims and audience.                                                                              |
| `grant_ambiguous`             | 409    | Several grants with different credentials accept the token. Send `grant_id`.                                                                                                                                                  |
| `grant_session_limit_reached` | 429    | 100 live sessions. Retry at `meta.available_at`.                                                                                                                                                                              |
| `issuer_unavailable`          | 503    | Issuer keys unreadable. Retry same request. Cached keys verify up to an hour; keys read at most every 30 s.                                                                                                                   |
| `grant_credential_invalid`    | 400    | At `generate-intent`: untrusted issuer without signed keys, signed keys for a trusted or vendor-domain issuer, key without `kid` or duplicated `kid`, missing required claims, missing or extra audience, weak or invalid key |

## Security notes and limits

- The owner signs issuer, audience and claims, or the key; the API cannot create or widen a federated grant.
- The API stores only the session hash and the signed binding.
- Tokens are verified before claims are matched; refusals of unverified tokens read the same.
- Keys are fetched only for issuers a live grant names; no redirects, 64 KiB cap, 5 s timeout, fail closed.
- A compromised issuer or pinned workload (e.g. malicious commit on the pinned branch) can act within the grant until revoked; policy, timelock, approvals and budget still bound it. A key-bound grant trusts the host holding the key.
- Each exchange is audited as `agent.grant_session_opened`.

| Limit                          | Value                                        |
| ------------------------------ | -------------------------------------------- |
| Session lifetime               | 15 min default, max 60, never past the grant |
| Live sessions per grant        | 100                                          |
| Live grants per agent          | 50                                           |
| Grant expiry                   | At most 365 days ahead                       |
| `claims`                       | 1 to 16                                      |
| Signed issuer keys (`jwks`)    | Up to 4                                      |
| Subject token                  | At most 16,384 characters                    |
| Assertion or proof `exp`       | At most 5 minutes after `iat`                |
| `jti`                          | 16 to 256 characters, single use             |
| Kubernetes `expirationSeconds` | At most 86,400                               |
