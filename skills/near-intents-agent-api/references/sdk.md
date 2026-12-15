# Agent SDK (@near-intents-agent-api/sdk)

Source: https://docs.near-intents.org/integration/agent-api/sdk.md, https://docs.near-intents.org/integration/agent-api/quickstart/introduction.md, https://docs.near-intents.org/integration/agent-api/quickstart/execute-actions.md

- Install: `npm install @near-intents-agent-api/sdk` (Node.js 24 or later, MIT). Current version per docs: 0.9.3.
- Backend only: it holds your partner API key. Owner signing happens in your frontend with the owner's wallet.
- Thin: no wallet signers, no React hooks, no browser entry point, no automatic retries, types only. Types are generated from the API's OpenAPI document.
- Runnable examples: https://github.com/NEAR-Intents-Agent-API/examples

## Client

```typescript
import { createAgentApi } from "@near-intents-agent-api/sdk";

const api = createAgentApi({
  apiKey: process.env.NEAR_INTENTS_AGENT_API_KEY!,
  baseUrl: process.env.NEAR_INTENTS_AGENT_API_URL,
});

const me = await api.whoami();
const network = await api.getNetwork();
const tokens = await api.getTokens();
```

| Option             | Default                                                                                                                                       | Description                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `apiKey`           | required                                                                                                                                      | Partner API key, sent as `X-API-Key`                                           |
| `baseUrl`          | `https://api.agentsonintents.com`                                                                                                             | API origin, no path. HTTPS, or HTTP for `localhost`.                           |
| `grantToken`       | none                                                                                                                                          | `ngt_…` or `ngs_…`. Prefer `api.forGrant(token)`, a separate client per grant. |
| `timeoutMs`        | 150 s for swap, `placeLimitOrder`, withdraw, transfer, shield. 65 s for everything else, including dry swap, limit-order and withdraw quotes. | Per-request timeout                                                            |
| `maxResponseBytes` | 8 MiB                                                                                                                                         | Response size limit, checked before JSON parsing, including errors             |
| `fetch`            | global `fetch`                                                                                                                                | Custom fetch for tests or instrumentation                                      |

Every method also takes `{ signal }`. Requests omit cookies and reject redirects. Method names and SDK options are camelCase (`waitMs`, `idempotencyKey`, `signal`); request bodies, query parameters and response fields are snake_case as on the wire.

## Grant-bound clients

```typescript
import { createGrantCredential } from "@near-intents-agent-api/sdk";

const { token, commitment } = createGrantCredential();
const assistant = api.forGrant(token);
const execution = await assistant.swap(agentId, {
  origin_asset: "nep141:wrap.near",
  destination_asset: "nep141:usdt.tether-token.near",
  amount: "1000000000000000000000000",
});
```

`forGrant` sends `X-Grant-Token` only on calls that need it (swap, withdraw, transfer, shield, recover, sign and the other grant-gated routes). Create one client per grant so concurrent calls never borrow another grant's token. `grantCommitment(token)` returns the commitment of an existing token.

Workload clients (SDK 0.9.2+):

```typescript
import {
  createWorkloadKey,
  localJwkSigner,
  oidcGrantAudience,
  DEFAULT_BASE_URL,
} from "@near-intents-agent-api/sdk";

const audience = oidcGrantAudience(DEFAULT_BASE_URL, agentId);
const bot = api.forGrantSession(agentId, { subjectToken: () => requestPlatformToken(audience) });

const { privateJwk, publicJwk } = createWorkloadKey("Ed25519");
const strict = api.forGrantProof({ grantId, signer: localJwkSigner(privateJwk) });

await bot.transfer(agentId, { asset: "nep141:wrap.near", amount: "1", recipient: "bob.near" });
```

`forGrantSession` exchanges on the first delegated call, caches the session, and from 60 s before it ends (never before mid-life) re-exchanges in the background. `forGrantProof` signs a new proof for every attempt and repeats the same `Idempotency-Key`. Both need `baseUrl` to be the URL the API publishes as its own. See `workload-identity.md`.

## Owner actions

```typescript
const generated = await api.generateIntent({ type: "agent_freeze", agent_id: agentId });
const signedData = await signWithWallet(generated.intent);
await api.submitIntent({
  type: generated.type,
  correlation_id: generated.correlation_id,
  signed_data: signedData,
});
const status = await api.getStatus(generated.correlation_id, { waitMs: 30_000 });
```

`signWithWallet` is your own wallet integration (see `owner-signing.md`). New EVM-owned agents fail with `owner_type_unsupported` unless enabled: check `getNetwork().supported_owner_types`.

## Errors

Non-2xx responses throw `AgentApiError`. Branch on `code`, never on `title` or `detail`.

| Property            | Description                                                                                                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`            | HTTP status                                                                                                                                                                                                                   |
| `code`              | Stable snake_case code of the first error                                                                                                                                                                                     |
| `title`, `detail`   | Human-readable. Do not branch on them.                                                                                                                                                                                        |
| `layer`             | `request`, `auth`, `grant`, `policy`, `budget`, `balance`, `provider` or `api` (type `ApiErrorLayer`). SDK 0.7+.                                                                                                              |
| `retryable`         | `true` when the identical request with the same key can succeed after a short wait, including after a server error whose request may have taken effect. `false` means repeating will not help now, not that nothing was sent. |
| `availableAt`       | Earliest time to submit again (rate limits, `policy_schedule_denied`)                                                                                                                                                         |
| `retryAfterSeconds` | `Retry-After` in whole seconds when sent. SDK 0.7.2+.                                                                                                                                                                         |
| `availableAmount`   | On `insufficient_balance`, what the balance can still spend (`meta.available_amount`). SDK 0.7+.                                                                                                                              |
| `minAmount`         | On `amount_too_low`, the route minimum in atomic units when stated. SDK 0.7+ (earlier: `errors[0].meta.min_amount`).                                                                                                          |
| `requestId`         | Share with support                                                                                                                                                                                                            |
| `errors`            | Every error entry. Validation failures return one per field.                                                                                                                                                                  |
| `idempotencyKey`    | The key transmitted, when it had one                                                                                                                                                                                          |

- `AgentApiRequestError`: transport, timeout, cancellation and parse failures on a call sent with an idempotency key. Keeps `idempotencyKey` and the original error as `cause`.
- Calls without a key (reads, dry quotes, `submitIntent`, native signing methods) throw the original error: `TypeError`, `TimeoutError`, `AbortError` or `SyntaxError`.
- `AgentApiResponseTooLargeError`: response over the size limit (`idempotencyKey` is `undefined` on a call without a key).
- A failed write may still have reached the API: reconcile before retrying.

```typescript
import { AgentApiError } from "@near-intents-agent-api/sdk";

try {
  await api.submitIntent(submission);
} catch (error) {
  if (error instanceof AgentApiError && error.code === "policy_revision_conflict") {
    await regenerateAndResign();
  }
  throw error;
}
```

## Idempotency

Every write that creates work (`generateIntent`, `swap`, `placeLimitOrder`, `withdraw`, `transfer`, `shield`, `deposit`, `recover`, `nativeNearTransfer`, `nativeNearCall`) carries an `Idempotency-Key`. If omitted, the SDK generates one and returns it as `result.idempotencyKey`. Create and store the key before you send:

```typescript
import { createIdempotencyKey } from "@near-intents-agent-api/sdk";

const idempotencyKey = createIdempotencyKey();
await saveRequest({ agentId, request, idempotencyKey });
await assistant.transfer(agentId, request, { idempotencyKey });
```

- Retry = same body, same key. The SDK never retries by itself.
- A new key is new work: never use one to retry an `UNCERTAIN` operation. `recover` requires the original key.
- No key needed: swap quotes (`dry: true`), limit-order previews (`dry: true`), reads, limit-order cancels, `submitIntent`.
- A withdrawal preview (`withdraw` with `dry: true`) carries a key like the withdrawal; from SDK 0.5.2 the SDK creates it unless you pass one.
- Lost response without a saved `correlation_id`: `lookupOperations(agentId, idempotencyKey)` (SDK 0.9.3+) returns `{ data, retired }` without resending. Both empty is inconclusive.

## Pagination

Growing lists return `{ data, next_cursor }`; pass `next_cursor` back as `cursor` until `null`.

```typescript
let cursor: string | undefined;
do {
  const page = await api.getHistory(agentId, { limit: 50, cursor });
  for (const entry of page.data) console.log(entry.correlation_id, entry.type, entry.status);
  cursor = page.next_cursor ?? undefined;
} while (cursor);
```

`listGrants`, `listApprovals` and `getTokens` return plain arrays (`listApprovals` drops the listing's `truncated` flag). Each approval carries `votes`: `{ voter, verdict, voted_at }`, oldest first. `listLimitOrders` takes `limit` and `offset` and returns `{ data }` with no `next_cursor`: raise `offset` until a page is empty. `getPolicyHistory` uses a numeric `cursor`. `getContainment` takes `grants_cursor` and `operations_cursor`.

## Types

All request, response and view types are exported: `Policy`, `OwnerWallet`, `AgentView`, `StatusResponse`, `GenerateIntentRequest`, `GenerateIntentResponse`, `SignedData`, `SwapRequest`, `LimitOrderRequest`, `LimitOrderView`, and more. `getStatus` returns a union discriminated by `type`: narrow on `status.type` or use `StatusResponseOf<"swap">`.

```typescript
const status = await api.getStatus(execution.correlation_id);
if (status.type === "swap") console.log(status.details.amount_out);
```

The package ships types only. For runtime validation or another language, generate a client from `https://api.agentsonintents.com/openapi.json`.

## Methods

Owner intents and status:

| Method                                                             | Endpoint                               |
| ------------------------------------------------------------------ | -------------------------------------- |
| `generateIntent(request, { idempotencyKey?, signal? })`            | `POST /v1/generate-intent`             |
| `submitIntent({ type, correlation_id, signed_data }, { signal? })` | `POST /v1/submit-intent`               |
| `getStatus(correlationId, { waitMs?, refresh?, signal? })`         | `GET /v1/status`                       |
| `getHistory(agentId, { cursor?, limit?, include_unpaid? })`        | `GET /v1/agents/{agent_id}/history`    |
| `lookupOperations(agentId, idempotencyKey, options?)`              | `GET /v1/agents/{agent_id}/operations` |

Agents and balances:

| Method                                                            | Endpoint                                            |
| ----------------------------------------------------------------- | --------------------------------------------------- |
| `listAgents({ external_user_id?, cursor? })`                      | `GET /v1/agents`                                    |
| `getAgent(agentId)`                                               | `GET /v1/agents/{agent_id}`                         |
| `getWallet(agentId)`                                              | `GET /v1/agents/{agent_id}/wallet`                  |
| `getBalances(agentId, { source?, asset? })`                       | `GET /v1/agents/{agent_id}/balances`                |
| `getAddress(agentId, "near")`                                     | `GET /v1/agents/{agent_id}/addresses/{chain}`       |
| `getContainment(agentId, { grants_cursor?, operations_cursor? })` | `GET /v1/agents/{agent_id}/containment`             |
| `listProviderRecords(agentId, kind, { limit?, offset?, type? })`  | `GET /v1/agents/{agent_id}/provider/{kind}`         |
| `listLimitOrders(agentId, { open?, limit?, offset? })`            | `GET /v1/agents/{agent_id}/limit-orders`            |
| `getLimitOrder(agentId, orderId)`                                 | `GET /v1/agents/{agent_id}/limit-orders/{order_id}` |

Rules and access:

| Method                                                                           | Endpoint                                            |
| -------------------------------------------------------------------------------- | --------------------------------------------------- |
| `getPolicy(agentId)`                                                             | `GET /v1/agents/{agent_id}/policy`                  |
| `getPolicyHistory(agentId, { cursor?, limit? })`                                 | `GET /v1/agents/{agent_id}/policy/history`          |
| `listGrants(agentId)`                                                            | `GET /v1/agents/{agent_id}/grants`                  |
| `exchangeGrantToken(agentId, { subject_token, subject_token_type?, grant_id? })` | `POST /v1/agents/{agent_id}/grants/token`           |
| `listApprovals(agentId)`                                                         | `GET /v1/agents/{agent_id}/approvals`               |
| `getApproval(agentId, approvalId)`                                               | `GET /v1/agents/{agent_id}/approvals/{approval_id}` |
| `listScheduledExecutions(agentId, { cursor?, limit? })`                          | `GET /v1/agents/{agent_id}/executions/scheduled`    |

Agent actions (need a grant):

| Method                                                                     | Endpoint                                                                               |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `swap(agentId, request, options)`                                          | `POST /v1/agents/{agent_id}/swap`                                                      |
| `placeLimitOrder(agentId, request, options)`                               | `POST /v1/agents/{agent_id}/limit-orders`                                              |
| `cancelLimitOrder(agentId, orderId)`                                       | `POST /v1/agents/{agent_id}/limit-orders/{order_id}/cancel`                            |
| `cancelAllLimitOrders(agentId)`                                            | `POST /v1/agents/{agent_id}/limit-orders/cancel-all`                                   |
| `withdraw(agentId, request, options)`                                      | `POST /v1/agents/{agent_id}/withdraw`                                                  |
| `transfer(agentId, request, options)`                                      | `POST /v1/agents/{agent_id}/transfer`                                                  |
| `shield(agentId, request, options)`                                        | `POST /v1/agents/{agent_id}/shield`                                                    |
| `unshield(agentId, request, options)`                                      | `POST /v1/agents/{agent_id}/unshield` (always refused with `public_balance_exit_only`) |
| `recover(agentId, request, { idempotencyKey })`                            | `POST /v1/agents/{agent_id}/recover`                                                   |
| `nativeNearSignMessage(agentId, { message, recipient, nonce, encoding? })` | `POST /v1/agents/{agent_id}/native/near/sign-message`                                  |
| `nativeNearTransfer(agentId, request, options)`                            | `POST /v1/agents/{agent_id}/native/near/transfer`                                      |
| `nativeNearCall(agentId, request, options)`                                | `POST /v1/agents/{agent_id}/native/near/call`                                          |
| `nativeEvmSignTypedData(agentId, request)`                                 | `POST /v1/agents/{agent_id}/native/evm/sign-typed-data`                                |
| `nativeEvmSignMessage(agentId, request)`                                   | `POST /v1/agents/{agent_id}/native/evm/sign-message`                                   |
| `nativeEvmSignIntent(agentId, { payload, one_click_quotes? })`             | `POST /v1/agents/{agent_id}/native/evm/sign-intent`                                    |
| `nativeEvmSignTransaction(agentId, request)`                               | `POST /v1/agents/{agent_id}/native/evm/sign-transaction`                               |
| `nativeSolanaSignIn(agentId, request)`                                     | `POST /v1/agents/{agent_id}/native/solana/sign-in`                                     |
| `nativeSolanaSignMessage(agentId, request)`                                | `POST /v1/agents/{agent_id}/native/solana/sign-message`                                |
| `nativeSolanaSignIntent(agentId, { payload, one_click_quotes? })`          | `POST /v1/agents/{agent_id}/native/solana/sign-intent`                                 |
| `nativeSolanaSignTransfer(agentId, { unsigned_tx, recipient })`            | `POST /v1/agents/{agent_id}/native/solana/sign-transfer`                               |
| `nativeSolanaSignTransaction(agentId, request)`                            | `POST /v1/agents/{agent_id}/native/solana/sign-transaction`                            |

Notes on actions:

- `swap` with `dry: true` returns a quote, no grant, no key. `placeLimitOrder` with `dry: true` is the same for a limit order (`QuoteResponse` with `warnings`); the live call answers `SUCCESS` once funded and resting, not filled.
- `withdraw` with `dry: true` previews under the grant and a key; `fee` is `null` when the preview cannot value what arrives (a public bridged withdrawal states no `amount_out`).
- Quotes are never refused by account rules or balance; each failing rule appears in `warnings` under the live code. `unsupported_token` and `invalid_address` throw before any provider call. A withdrawal or preview to a NEAR account with no storage on the token contract throws `recipient_storage_unregistered` (409). Archived, deleted or frozen accounts get `agent_archived`, `agent_deleted`, `wallet_frozen`.
- `nativeNearTransfer` and `nativeNearCall` take an idempotency key; the signing methods answer at once. SDK 0.5.3 replaced `sign` with `nativeNearSignMessage`.
- SDK 0.7.4+: `nativeEvmSignIntent`, `nativeSolanaSignIntent` (answer `IntentSignature`), `nativeSolanaSignIn` (answers `SolanaSignIn` with `signed_message`), `nativeSolanaSignTransfer` (answers `NativeSignature`). SDK 0.8.2+: `one_click_quotes` (up to 2 unchanged 1Click `POST /v0/quote` answers, typed `OneClickQuote`). Rule types: `SignIntentRules`, `EvmSignIntentRequest`, `SolanaSignIntentRequest`, `SolanaSignInRequest`, `SolanaSignTransferRequest`.

Workload identity:

| Method or helper                                                                                                    | Description                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `exchangeGrantToken(agentId, { subject_token, subject_token_type?, grant_id? }, options?)`                          | Trades an OIDC token or key assertion for an `ngs_…` session. Answers `access_token`, `expires_in`, `expires_at`, `grant_id`, `label`. Needs only the API key.                                                                                                     |
| `forGrantSession(agentId, { subjectToken, subjectTokenType?, grantId?, refreshBeforeSeconds? })` or `{ signer, … }` | Exchanges on first use, caches, re-exchanges from `refreshBeforeSeconds` (default 60) before end, never before mid-life, shares one exchange between concurrent calls. A session refused with `agent_grant_required` is dropped and the next call exchanges again. |
| `forGrantProof({ grantId, signer })`                                                                                | Signs an `X-Grant-Proof` per request; each retry signs a new proof under the same `Idempotency-Key`                                                                                                                                                                |
| `createWorkloadKey("Ed25519" or "P-256")`                                                                           | `{ privateJwk, publicJwk }`                                                                                                                                                                                                                                        |
| `localJwkSigner(privateJwk)`                                                                                        | `WorkloadSigner` for an in-process key                                                                                                                                                                                                                             |
| `jwkThumbprintUri(publicJwk)`                                                                                       | RFC 9278 thumbprint URI, the `iss` and `sub` of assertions and proofs                                                                                                                                                                                              |
| `oidcGrantAudience(baseUrl, agentId)`                                                                               | Audience the workload requests its identity token for                                                                                                                                                                                                              |
| `createKeyAssertion(signer, { baseUrl, agentId })`                                                                  | Single-use assertion to send as `subject_token`                                                                                                                                                                                                                    |
| `createGrantProof(signer, { grantId, method, url, body?, idempotencyKey? })`                                        | `X-Grant-Proof` value for one request                                                                                                                                                                                                                              |

A `WorkloadSigner` is `{ publicJwk, sign(signingInput) }`; `sign` returns the raw 64-byte JWS signature (Ed25519 over the bytes, or P-256 ECDSA over their SHA-256 as `r || s`). A KMS returns DER, which must be converted. Types: `GrantIssueCredential`, `OidcGrantCredential`, `PublicKeyGrantCredential`, `GrantPublicKeyJwk`, `OidcSigningKey`, `GrantCredentialType`, `GrantTokenExchangeRequest`, `GrantTokenExchangeResponse`, `SubjectTokenType`, `WorkloadSigner`, `WorkloadKey`, `WorkloadPrivateJwk`, `GrantProofRequest`, `GrantSessionOptions`.

Funding, transparency, account:

| Method                                                     | Endpoint                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `deposit(agentId, request, options)`                       | `POST /v1/agents/{agent_id}/deposit` (API key only; `amount` optional; refunds to `details.refund_to`) |
| `getOperationProof(agentId, correlationId, { from_size })` | `GET /v1/agents/{agent_id}/operations/{correlation_id}/proof`                                          |
| `whoami()`                                                 | `GET /v1/whoami`                                                                                       |
| `getPartnerQuota()`                                        | `GET /v1/quotas`                                                                                       |
| `getNetwork()`                                             | `GET /v1/network` (public)                                                                             |
| `getTokens()`                                              | `GET /v1/tokens` (public)                                                                              |

Receipts (SDK 0.9.0+): `getReceipt(agentId, correlationId)` (`GET /v1/agents/{agent_id}/operations/{correlation_id}/receipt`), `listReceipts(agentId, { type?, limit?, cursor? })` (`GET /v1/agents/{agent_id}/receipts`), and offline `verifyReceipt`, `verifyPaymentReceipt`, `logTileReader`, with errors `ReceiptNotCoveredError`, `LogUnavailableError`, `NoteError`, `ProofError`.

Endpoints in the OpenAPI with no SDK method named in the docs: `POST /v1/agents/{agent_id}/grants/{grant_id}/revoke`, `POST /v1/agents/{agent_id}/grants/revoke`, `GET /v1/releases`, `GET /v1/releases/latest`, `GET /v1/releases/{version}`. Call them over plain HTTP.

`verifyOperationProof(proof, origin, trusted)` checks a proof offline and throws `NoteError` or `ProofError`. From SDK 0.8.0 it requires `trusted`; `fetchWitnessCheckpoint(apiUrl, origin, witnessPublicKey)` fetches a fresh checkpoint from the witness on `front-1` (pin the key yourself). See `tee-transparency-receipts.md`.

Helpers: `createGrantCredential()`, `grantCommitment(token)`, `createIdempotencyKey()`, `api.forGrant(token)`, `api.forGrantSession(...)`, `api.forGrantProof(...)`, `DEFAULT_BASE_URL` (`https://api.agentsonintents.com`).

## Behavior

- No automatic retries. Retry a write yourself with the same `idempotencyKey` and body.
- `getStatus` accepts `waitMs` up to 30,000. A poll can return a non-terminal status; keep polling the same `correlation_id`. After `NEEDS_REVIEW` is resolved, call `getStatus(id, { refresh: true })`.
- Writes that take an idempotency key return the response plus `idempotencyKey`.

## Polling helper (from the quickstart)

```typescript
import { createAgentApi, type StatusResponse } from "@near-intents-agent-api/sdk";

export const api = createAgentApi({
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

export async function settled(
  correlationId: string,
  timeoutMs = 10 * 60_000,
): Promise<StatusResponse> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const status = await api.getStatus(correlationId, { waitMs: 30_000 });
    if (!pending.has(status.status)) return status;
  }
  throw new Error(`${correlationId} is still pending. Keep polling the same correlation_id.`);
}
```

## Retry pattern

```typescript
import {
  AgentApiError,
  AgentApiRequestError,
  createIdempotencyKey,
} from "@near-intents-agent-api/sdk";

const request = { asset: USDT_NEAR, amount: "1000000", recipient: ownerAccountId };
const idempotencyKey = createIdempotencyKey();

async function sendTransfer() {
  try {
    const execution = await assistant.transfer(agentId, request, { idempotencyKey });
    return await settled(execution.correlation_id);
  } catch (error) {
    if (error instanceof AgentApiRequestError) {
      const retried = await assistant.transfer(agentId, request, {
        idempotencyKey: error.idempotencyKey,
      });
      return await settled(retried.correlation_id);
    }
    if (error instanceof AgentApiError) {
      console.log(error.status, error.code, error.retryable, error.availableAt, error.requestId);
    }
    throw error;
  }
}
```
