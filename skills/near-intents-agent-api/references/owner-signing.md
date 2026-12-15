# Owner signing, owner accounts and signing standards

Source: https://docs.near-intents.org/integration/agent-api/owner-signing.md, https://docs.near-intents.org/integration/agent-api/owner-accounts.md, https://docs.near-intents.org/integration/agent-api/signing-standards.md, https://docs.near-intents.org/integration/agent-api/quickstart/create-an-agent.md

## The flow (every owner intent)

1. Backend: `POST /v1/generate-intent` with `type` and fields (optional `Idempotency-Key`). Response: `correlation_id` (`intent_…`), `agent_id`, `status: "PENDING_SIGNATURE"`, `expires_at`, `signer`, `intent: { standard, payload }`, `preview`.
2. Frontend: show `preview`, have the owner's wallet sign `intent.payload` unchanged, using the method for `intent.standard`.
3. Backend: `POST /v1/submit-intent` with `{ type, correlation_id, signed_data }`. `signed_data` is the intent plus the wallet's output. Resubmitting the same signature is safe.
4. Backend: `GET /v1/status?correlation_id=…&wait_ms=30000` until `SUCCESS` or `FAILED`.

Your backend keeps the partner API key and grant tokens; the browser only receives `correlation_id`, `intent` and `preview`. Before you create or submit an intent for a user, check that the user owns the agent. Do not trust a `correlation_id` sent from a browser without that check. Keep the `Idempotency-Key` stable for one logical request: a retry with the same key and body returns the same intent.

```typescript
import { createAgentApi, createGrantCredential } from "@near-intents-agent-api/sdk";
import type { GenerateIntentResponse, SignedData } from "@near-intents-agent-api/sdk";

const api = createAgentApi({ apiKey: process.env.NEAR_INTENTS_AGENT_API_KEY! });
const pending = new Map<string, { userId: string; type: GenerateIntentResponse["type"] }>();

export async function generateGrant(userId: string, agentId: string, sessionId: string) {
  const { token, commitment } = createGrantCredential();
  await storeEncryptedToken(userId, agentId, token);
  const generated = await api.generateIntent(
    {
      type: "grant_issue",
      agent_id: agentId,
      label: "Trading assistant",
      credential: commitment,
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    },
    { idempotencyKey: `grant-${agentId}-${sessionId}` },
  );
  pending.set(generated.correlation_id, { userId, type: generated.type });
  return {
    correlation_id: generated.correlation_id,
    intent: generated.intent,
    preview: generated.preview,
  };
}

export async function submitSigned(
  userId: string,
  body: { correlation_id: string; signed_data: SignedData },
) {
  const stored = pending.get(body.correlation_id);
  if (!stored || stored.userId !== userId) throw new Error("not this user's intent");
  await api.submitIntent({
    type: stored.type,
    correlation_id: body.correlation_id,
    signed_data: body.signed_data,
  });
  return api.getStatus(body.correlation_id, { waitMs: 30_000 });
}
```

Frontend wallet call (the SDK has no signers; `wallet`, `walletClient`, `account`, `startAuthentication` come from a NEAR wallet selector, viem and `@simplewebauthn/browser`):

```typescript
import type { GenerateIntentResponse, SignedData } from "@near-intents-agent-api/sdk";

export async function signWithWallet(
  intent: GenerateIntentResponse["intent"],
): Promise<SignedData> {
  switch (intent.standard) {
    case "nep366": {
      const { signedDelegateActions } = await wallet.signDelegateActions({
        delegateActions: [intent.payload],
      });
      return { ...intent, signed_delegate: signedDelegateActions[0] };
    }
    case "nep413": {
      const nonce = Uint8Array.from(atob(intent.payload.nonce), (c) => c.charCodeAt(0));
      const { publicKey, signature } = await wallet.signMessage({ ...intent.payload, nonce });
      return { ...intent, public_key: publicKey, signature };
    }
    case "eip712":
      return {
        ...intent,
        signature: await walletClient.signTypedData({ account, ...intent.payload }),
      };
    case "webauthn":
      return { ...intent, credential: await startAuthentication({ optionsJSON: intent.payload }) };
  }
}
```

| Standard   | `signed_data` fields added to the intent         |
| ---------- | ------------------------------------------------ |
| `nep366`   | `signed_delegate`: base64 Borsh `SignedDelegate` |
| `nep413`   | `public_key` and `signature`                     |
| `eip712`   | `signature`: `0x`-prefixed, 65 bytes             |
| `webauthn` | `credential`: the `AuthenticationResponseJSON`   |

The API accepts base58, base64 and hex NEAR signatures, and normalizes EVM recovery IDs and WebAuthn DER signatures. Do not rebuild, hash or reorder the payload (`intent_payload_mismatch`).

## Which standard

| Owner   | Wallet requests (on-chain)                            | Consent messages (off-chain)                          |
| ------- | ----------------------------------------------------- | ----------------------------------------------------- |
| NEAR    | `nep366` delegate action                              | `nep413` signed message                               |
| EVM     | `eip712` `WalletMessage` for the owner's `0s` account | `eip712` `Authorization` message                      |
| Passkey | `webauthn` assertion over a NEP-616 wallet request    | `webauthn` assertion over a NEP-641 off-chain message |

- Wallet requests: `agent_create`, `agent_freeze`, `agent_unfreeze`, `agent_delete`, and a `policy_update` that changes the wallet's rules (actions, assets, limits, approval, `max_actions_per_hour`). The API relays and pays gas. Window 600 s.
- Consent messages: `grant_issue`, `grant_revoke`, `execution_cancel`, `agent_archive`, `agent_restore`, `approval_vote`, and a `policy_update` that changes only `destinations`, `budget`, `timelock_ms`, `schedule` or `limit_order` (`max_deviation_bps`). No chain, no gas. Window about 290 s (passkey about 270 s).
- A NEAR owner's `policy_update` can come back as either `nep366` or `nep413`. Always pick the wallet call from `intent.standard`, never from the intent type.

## Signing windows

| Request          | Window                            | Notes                                                                        |
| ---------------- | --------------------------------- | ---------------------------------------------------------------------------- |
| Wallet requests  | 600 s                             | EVM and passkey requests are stamped 30 s in the past, so about 570 s remain |
| Consent messages | about 290 s                       | Passkey about 270 s (timestamp 30 s in the past, valid 300 s)                |
| `approval_vote`  | about 290 s (passkey about 270 s) | Never longer than the approval's own expiry                                  |

After `expires_at`: `intent_expired`, generate a new intent. A NEAR delegate action also has its own nonce and block height limit: `policy_delegate_expired` if the key can no longer execute it.

## Preview

Always show `preview` next to the wallet prompt:

- `preview.summary`: one-line description.
- `preview.policy`: for `agent_create` and `policy_update`, the complete resulting policy (not a diff).
- `preview.deletion`: for `agent_delete`, what would be lost.
- `preview.approval`: for `approval_vote`, the request being voted on.

## Owner intent types

| Type                              | Fields                                                 | Purpose                                                                                                                                                                              |
| --------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agent_create`                    | `name`, `owner`, `policy`, optional `external_user_id` | Create an agent with its complete first policy                                                                                                                                       |
| `policy_update`                   | `agent_id`, `policy`, `expected_revision`              | Replace the complete policy                                                                                                                                                          |
| `agent_freeze` / `agent_unfreeze` | `agent_id`                                             | Stop or resume all actions                                                                                                                                                           |
| `grant_issue`                     | `agent_id`, `label`, `credential`, `expires_at`        | Let a credential act. `credential` is the token's SHA-256 fingerprint, or `{ type: "oidc", issuer, claims }`, or `{ type: "public_key", jwk }`. `expires_at` at most 365 days ahead. |
| `grant_revoke`                    | `agent_id`, `grant_id`                                 | End a grant                                                                                                                                                                          |
| `execution_cancel`                | `agent_id`, `correlation_id`                           | Cancel a `QUEUED` action before it runs                                                                                                                                              |
| `approval_vote`                   | `agent_id`, `approval_id`, `verdict`                   | Approve or reject an action waiting for approval                                                                                                                                     |
| `agent_archive` / `agent_restore` | `agent_id`                                             | Hide or restore. Archive needs a frozen agent, restore an unfrozen one.                                                                                                              |
| `agent_delete`                    | `agent_id`                                             | Delete with one signature over the wallet's `delete_wallet_policy`                                                                                                                   |

The OpenAPI adds two things the guides do not describe:

- `agent_create` takes an optional `grant: { label, credential, expires_at }` so one signature also authorizes the first grant (see `grants.md`).
- `payout_authorize`: `{ agent_id, key: "evm" | "solana", payout: { origin_asset, amount_in, destination_asset, min_amount_out, recipient, recipient_type: "DESTINATION_CHAIN" | "INTENTS" | "CONFIDENTIAL_INTENTS" }, valid_until }` (5 minutes to 24 hours ahead). It lets the agent's EVM or Solana key pay one 1Click deposit through `sign-intent` that `sign_intent.receivers` and `withdrawals` do not allow, without a policy change. After submitting (status `PROCESSING` while unused; refused with `wallet_frozen` or `native_method_denied` if frozen or the key's `sign_intent` is off), pass its `correlation_id` as `payout_authorization_id` to `sign-intent`. It binds to one payload and grant; it ends `SUCCESS` with `details.signed_correlation_id`, or `FAILED` with `payout_authorization_expired`, `payout_authorization_voided` or `payout_authorization_refused`. `preview.payout` shows the terms. See `native-accounts.md`.

For a federated `credential`, the signed grant message carries the whole object in `owner_message.credential`. The API adds the audience for every issuer except Microsoft Entra ID, so leave it out. Claim names and values are printable ASCII, like the label.

`policy_update` needs the complete policy and `expected_revision` from `GET /v1/agents/{agent_id}/policy`. If it changed since: `policy_revision_conflict`; read again and generate a new intent.

## Approval votes

When the policy sets `owner_approval: true`, every outgoing agent action waits for the owner's vote. The owner is the only approver; the vote needs no grant and costs no gas (sent to the wallet provider off-chain). At most 100 requests per agent wait for a vote at once; the next is refused with `approval_backlog_full`.

Signed string: `${verdict}:${approval_id}:${wallet_pubkey}:${request_hash}` where `verdict` is `approve` or `reject`. You never build it; it is in `intent.payload`.

| Owner   | Standard   | How the vote is signed                                                                                                                      |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| NEAR    | `nep413`   | Vote string is `message`, signed by the owner key from `agent_create`. `recipient` is the wallet provider's contract, not the API hostname. |
| EVM     | `eip712`   | Vote string is the `payload` of an `Authorization` message; the owner's `0s` wallet contract confirms it                                    |
| Passkey | `webauthn` | Vote string is the payload of an off-chain message; the passkey signs its hash; the `0s` wallet confirms                                    |

Behavior:

- `reject`: the request never ran; the API releases its USD budget charge once it observes the rejection; the operation settles `FAILED` with `details.never_executed`. A reject cast within a block or two of a policy change can be stored without cancelling; the API resends the signed reject up to 3 times, 2.5 s apart. Vote status `details`: `{ approval_id, verdict, repeat_required, confirmation? }`. `repeat_required: true` means still pending: generate a new `approval_vote` and sign another `reject`. `null` = not known yet, `false` = nothing more to do. `confirmation: "cancellation_observed"` = the reject took effect.
- `approve`: the API first re-runs the admission checks (grant live and unexpired, policy applied and not frozen, destination still allowed). Failure gives `authorization_stale`, `wallet_frozen` or `policy_destination_denied`; nothing reaches the provider; the request stays held for a `reject` while the refusal can clear. If the policy, owner or lifecycle moved on, or the grant was revoked or expired, it fails with `authorization_stale`. After the approval's `expires_at`, it fails with `expired`. Either way it settles `FAILED` with `details.never_executed`, budget released, it leaves the approvals list, and a later `approve` gets `authorization_stale` or `approval_closed`.
- An `approve` for a request not yet recorded under its approval (dispatch reply lost) is refused with `approval_not_recorded`; resend the same vote a few minutes later.
- The schedule is not re-judged on a vote. A limit order's price is judged when placed and again when a timelock or approval releases it.
- `votes` on approvals lists votes submitted through this API as `{ voter, verdict, voted_at }`, `voter` = `near:<account>:<public_key>`, `evm:<account>` or `passkey:<account>`. Votes cast directly at the provider are not listed.

## Deleting an agent

`agent_delete` is one irreversible wallet request (600 s window). NEAR signs a `nep366` delegate action; EVM the `eip712` `WalletMessage`; passkey a `webauthn` assertion over the wallet request hash. The agent need not be frozen or archived first.

- Nothing is swept. Public and confidential balances still in the wallet are destroyed. Show `preview.deletion` (`assets_lost`, `public` and `confidential` balances, `beneficiary`, `open_limit_orders`) and have the owner withdraw first. Read the preview just before signing.
- Refused with `limit_orders_open` while resting limit orders are not payout-final: freeze (which cancels them), wait for payouts, submit again. Checked before balances.
- Refused with `deletion_assets_remaining` while any balance remains. The API re-reads balances before commit; funds that arrived since fail it with `deletion_assets_remaining`, an unreadable balance with `provider_unavailable`; recorded as `failed`, agent stays archived and restorable. `near_rpc_unavailable` (503, retryable) when RPC operators do not answer or disagree.
- A signature from a deletion later restored: `owner_command_stale`.
- Native accounts are not inventoried. Native NEAR goes to the sponsor (`beneficiary`); EVM and Solana funds are lost. `preview.deletion` has no `native_balance` field (removed in SDK 0.7.3).
- After acceptance: the API retires the wallet and archives the agent; the sponsor relays `delete_wallet_policy` in the background; the storage deposit (plus any native NEAR) returns to the sponsor; pending deposit addresses close as `FAILED` with `agent_deleted`, and funds sent to them later are lost.
- `details.policy_record` on status: `status` (`pending`, `deleted`, `absent`, `kept`, `unknown`), `transaction_hash`, `refund_to`, `storage_deposit_yocto`, `reason`. Keep polling while `pending`.
- `wallet_request_mismatch` (409) if the signed request does not delete exactly this agent's policy. `policy_delegate_expired` (409) if the delegate or `0s` wallet no longer accepts it.

## Owner accounts

Every agent is controlled by one NEAR account, the owner account, which installs and changes the policy on-chain.

| Owner signs with | Owner account                                    | Example                                      |
| ---------------- | ------------------------------------------------ | -------------------------------------------- |
| NEAR wallet      | Owner's own NEAR account                         | `alice.near`                                 |
| EVM wallet       | NEAR account derived from the EVM public key     | `0sf1117a98eed47ae8e152cb619ad12aea5d483ce2` |
| Passkey          | NEAR account derived from the passkey public key | `0s061dfb216c49c86a47ef98027a6eccefafd6839f` |

The owner account is separate from the agent's wallet. `GET /v1/agents/{agent_id}` returns both `owner_account` (null until `ACTIVE`, with `account_id`, `public_key`, `authority`) and `wallet`.

New agents currently take NEAR or passkey owners. EVM is gated: `agent_create` with an EVM owner returns `owner_type_unsupported` (400) unless the deployment lists `evm` in `supported_owner_types` of `GET /v1/network`. Existing EVM-owned agents keep working.

### What to pass as `owner`

Always the public key, never just an address.

```json
{ "type": "near", "account_id": "alice.near", "public_key": "ed25519:YOUR_FULL_ACCESS_PUBLIC_KEY" }
```

- `public_key` must be an `ed25519` full-access key on the account, else `owner_key_not_full_access` (403). Owner requests must be signed with this same key.

```json
{
  "type": "evm",
  "address": "0xyour_lowercase_address",
  "chain_id": 1,
  "public_key": "0xUNCOMPRESSED_SECP256K1_PUBLIC_KEY_WITHOUT_04_PREFIX"
}
```

- `public_key`: 64 bytes lowercase hex without `04`. `address` must match it, lowercase (`evm_public_key_mismatch`). The derived account depends only on `public_key`. `chain_id` positive integer. EOAs only (no EIP-1271).

```typescript
import { hashMessage, recoverPublicKey } from "viem";

const uncompressed = await recoverPublicKey({ hash: hashMessage(message), signature });
const owner = {
  type: "evm",
  address: address.toLowerCase(),
  chain_id: 1,
  public_key: `0x${uncompressed.slice(4)}`.toLowerCase(),
};
```

```json
{
  "type": "passkey",
  "credential_id": "BASE64URL_CREDENTIAL_ID",
  "public_key": "BASE64URL_DER_SPKI_P256_PUBLIC_KEY",
  "rp_id": "app.example.com",
  "origin": "https://app.example.com"
}
```

- `public_key`: ES256 (P-256) SPKI, base64url. COSE not accepted. `origin`: exact HTTPS origin. `rp_id`: hostname or parent domain. User verification required. Passkey prompts inside a cross-site iframe are refused.
- Registration (your app does it): `pubKeyCredParams` ES256 (`alg: -7`), require user verification, save credential ID, SPKI public key, `rp_id`, `origin`.

```typescript
import { createPublicKey } from "node:crypto";
import { convertCOSEtoPKCS } from "@simplewebauthn/server/helpers";

function spkiFromCose(cosePublicKey: Uint8Array): string {
  const point = convertCOSEtoPKCS(cosePublicKey);
  return createPublicKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: Buffer.from(point.subarray(1, 33)).toString("base64url"),
      y: Buffer.from(point.subarray(33, 65)).toString("base64url"),
    },
    format: "jwk",
  })
    .export({ format: "der", type: "spki" })
    .toString("base64url");
}
```

### `0s` accounts (EVM and passkey)

- `0s` + 40 hex characters, a NEP-616 deterministic wallet contract: hash of wallet code plus owner public key.
- Created by the API in the same sponsored `agent_create` transaction if missing (API pays gas and storage). If it already exists with the expected code, it is reused; with different code: `wallet_code_mismatch`.
- Only the owner's key can use it (EIP-712 for EVM, WebAuthn for passkey).

| Owner   | Wallet contract code                                                | Owner key in the account |
| ------- | ------------------------------------------------------------------- | ------------------------ |
| EVM     | `eip712-wallet-contract.trezu.near`                                 | `secp256k1:…`            |
| Passkey | `0saf343be226341c0eca7dba6d0b29d49bdff3ad03` (NEP-616 P-256 wallet) | `p256:…`                 |

Keys cannot change. A different key means a different `0s` account. No owner change, no key recovery, no transfer to another owner. If the owner loses access, nobody (including the Agent API) can change rules, issue grants or delete the agent.

## Standard details

NEP-366 (delegate action): `intent.payload` has `receiverId` and one or two `actions`, each a `FunctionCall` with `params`: `methodName`, `args`, `gas`, `deposit`. Sign with `signDelegateActions`, return `signed_delegate`. For a policy update the args include a hash of the complete policy, so the signature covers API-enforced rules too. For `agent_delete` the single action is `delete_wallet_policy`.

NEP-413 (signed message): `intent.payload` has `message` (JSON as text), `recipient` (API hostname; wallet provider's contract for `approval_vote`), `nonce` (32 random bytes, base64; decode before passing to the wallet). Return `public_key` and `signature`.

EIP-712: domain `{ "name": "NEAR Wallet Contract", "version": "1" }`, no `chainId`. Sign with `eth_signTypedData_v4`.

| `WalletMessage` field      | Meaning                                         |
| -------------------------- | ----------------------------------------------- |
| `chainId`                  | Always `mainnet` (NEAR network)                 |
| `signerId`                 | Owner's `0s` account                            |
| `nonce`                    | One-time number                                 |
| `createdAt`, `timeoutSecs` | `timeoutSecs` 600, `createdAt` 30 s in the past |
| `ops`                      | Wallet operations as JSON text                  |
| `out`                      | NEAR calls to make as JSON text                 |

| `Authorization` field | Meaning                                                       |
| --------------------- | ------------------------------------------------------------- |
| `purpose`             | Always `PROVE_OWNERSHIP`                                      |
| `recipient`           | API hostname (wallet provider's contract for `approval_vote`) |
| `payload`             | JSON object as text; the vote string for `approval_vote`      |

WebAuthn payload: `challenge` (base64url hash), `rpId`, `allowCredentials` (only the owner's passkey), `userVerification: "required"`, `timeout: 120000` ms (device prompt, not the signing window). Pass to `navigator.credentials.get` or `startAuthentication`. Wallet-request challenge = SHA3-256 of a NEP-616 wallet request; consent challenge = SHA3-256 of a NEP-641 off-chain message.

Consent messages are canonical JSON naming owner, tenant and agent, with a single-use nonce and deadline. `grant_issue` covers label, credential, expiry; off-chain `policy_update` covers complete policy, expected revision, expiry; `grant_revoke`/`execution_cancel` the grant or execution; `agent_archive`/`agent_restore` the agent bound to its current policy revision.

Rules: sign as is; use the given standard (`intent_standard_mismatch`); each intent works once (nonce), resubmitting the same signature is safe.

## Errors

| Code                                                                                           | Status | What to do                                                                     |
| ---------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------ |
| `intent_expired`                                                                               | 409    | Signing window closed. Generate a new intent.                                  |
| `intent_payload_mismatch`                                                                      | 409    | Submit `signed_data.payload` exactly as returned                               |
| `intent_standard_mismatch`                                                                     | 409    | Sign with `intent.standard`                                                    |
| `intent_type_mismatch`                                                                         | 409    | `type` does not match the intent behind this `correlation_id`                  |
| `intent_not_found`                                                                             | 404    | Check the `correlation_id`                                                     |
| `signer_mismatch`                                                                              | 409    | `nep413` or passkey signature from a different key or credential than `signer` |
| `policy_delegate_owner_mismatch`                                                               | 403    | `nep366` signed by a different account or key                                  |
| `owner_key_not_full_access`                                                                    | 403    | Owner NEAR key not a live full-access key                                      |
| `policy_delegate_expired`                                                                      | 409    | Request can no longer execute on NEAR. Generate a new intent.                  |
| `wallet_request_mismatch`                                                                      | 409    | Signed wallet request is not the one generated for this agent                  |
| `signature_invalid`                                                                            | 400    | Signature not in a format the wallet produces                                  |
| `owner_proof_invalid`, `policy_delegate_signature_invalid`, `wallet_request_signature_invalid` | 401    | Signature does not verify. Branch on the exact code.                           |
| `owner_nonce_invalid`                                                                          | 409    | Intent already used or expired                                                 |
| `policy_revision_conflict`                                                                     | 409    | Re-read the policy, generate a new intent                                      |
| `policy_too_large`                                                                             | 400    | Encrypted policy over 15,360 bytes. Fewer assets, limits or contracts.         |
| `policy_change_throttled`                                                                      | 429    | Retry at `meta.available_at`                                                   |
| `agent_not_bound`                                                                              | 409    | Agent still onboarding; wait for `agent_create` `SUCCESS`                      |
| `owner_type_unsupported`                                                                       | 400    | Owner type not accepted for new agents (EVM by default)                        |
| `evm_public_key_mismatch`                                                                      | 409    | `address` is not the address of `public_key`                                   |
| `wallet_code_mismatch`                                                                         | 409    | Existing `0s` account has unexpected code; this key cannot own an agent        |
| `wallet_code_untrusted`                                                                        | 409    | Wallet code on NEAR did not match. Contact support.                            |
| `wallet_rpc_unavailable`                                                                       | 503    | Could not reach NEAR. Retry shortly.                                           |

Which key error you get:

| Flow                                                      | Different key or account                                                                    | Key not full access                                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| NEAR `nep366` (wallet requests)                           | `policy_delegate_owner_mismatch` (403)                                                      | `owner_key_not_full_access` (403) at `agent_create`; later `policy_delegate_expired` (409) |
| NEAR `nep413` (consent, votes)                            | `signer_mismatch` (409)                                                                     | `owner_key_not_full_access` (403)                                                          |
| Passkey assertion                                         | `signer_mismatch` (409)                                                                     | n/a                                                                                        |
| EVM typed data, or passkey signature that does not verify | `owner_proof_invalid` (consent) or `wallet_request_signature_invalid` (wallet request), 401 | n/a                                                                                        |

Protocol references: NEP-366, NEP-413, NEP-616, NEP-641, EIP-712.
