# Native accounts: the agent's own NEAR, EVM and Solana keys

Source: https://docs.near-intents.org/integration/agent-api/native-accounts.md, https://docs.near-intents.org/integration/agent-api/policies-and-limits.md, https://docs.near-intents.org/integration/agent-api/sdk.md

Besides its NEAR Intents balance, every agent has a NEAR account, one EVM address (same on every EVM chain) and a Solana address. Every native method is off until the owner switches it on in the policy's `native` block. Routes: `POST /v1/agents/{agent_id}/native/…`.

Warning: native methods are for advanced users. `budget`, `timelock_ms`, `schedule` and `owner_approval` do not apply; `destinations` binds only the NEAR a transfer sends or a call attaches, and a Solana `sign-transfer` recipient. A NEAR call can move anything the listed contract holds for the agent. A signed EVM or Solana transaction, or EVM typed data such as a permit, can move everything at that address. Prefer the bounded methods (`sign_intent`, `solana.sign_in`, `solana.sign_transfer`) over `sign_message` and `sign_transaction`. Show the owner a warning before signing a policy that enables any native method.

## Addresses

`GET /v1/agents/{agent_id}/wallet` (`api.getWallet`):

| Field               | What it is                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `near_account_id`   | Agent's NEAR account: holds the NEAR Intents balance, signs NEP-413, sends native NEAR transfers and calls |
| `evm_account_id`    | EVM address (same on every EVM chain); `null` until reported                                               |
| `solana_account_id` | Solana address; `null` until reported                                                                      |

- EVM and Solana keys are separate; nothing they sign reaches the agent's NEAR Intents balance. The NEAR key can never sign for, call or send to `intents.near` or `intents.far`.
- EVM and Solana keys have their own NEAR Intents accounts: the lowercase `0x` EVM address, and the lowercase hex of the 32-byte Solana key. `sign-intent` spends from there.
- EVM `chain` values: `ethereum`, `polygon`, `base`, `arbitrum`, `optimism`, `bsc`, `avalanche`, `hyperevm`, `hood`.

## Turn methods on

```typescript
const current = await api.getPolicy(agentId);
if (current.policy === null || current.revision === null) throw new Error("policy_not_ready");

const generated = await api.generateIntent({
  type: "policy_update",
  agent_id: agentId,
  expected_revision: current.revision,
  policy: {
    ...current.policy,
    native: {
      near: { sign_message: ["app.example.com"], transfer: false, call: [] },
      evm: {
        sign_typed_data: [
          {
            name: "Exchange",
            version: "1",
            chain_id: 1337,
            verifying_contract: "0x0000000000000000000000000000000000000000",
          },
        ],
        sign_message: false,
        sign_transaction: false,
      },
      solana: { sign_in: ["app.example.com"], sign_message: false, sign_transaction: false },
    },
  },
});
```

| Switch                    | Type                                                | Route                                            |
| ------------------------- | --------------------------------------------------- | ------------------------------------------------ |
| `near.sign_message`       | NEAR accounts or domains                            | `native/near/sign-message` for listed recipients |
| `near.transfer`           | boolean                                             | `native/near/transfer`                           |
| `near.call`               | NEAR accounts                                       | `native/near/call` to listed contracts           |
| `evm.sign_typed_data`     | EIP-712 domains, each with optional `primary_types` | `native/evm/sign-typed-data`                     |
| `evm.sign_message`        | boolean                                             | `native/evm/sign-message`                        |
| `evm.sign_intent`         | sign-intent rules                                   | `native/evm/sign-intent`                         |
| `evm.sign_transaction`    | boolean                                             | `native/evm/sign-transaction`                    |
| `solana.sign_in`          | domains                                             | `native/solana/sign-in`                          |
| `solana.sign_message`     | boolean                                             | `native/solana/sign-message`                     |
| `solana.sign_intent`      | sign-intent rules                                   | `native/solana/sign-intent`                      |
| `solana.sign_transfer`    | boolean                                             | `native/solana/sign-transfer`                    |
| `solana.sign_transaction` | boolean                                             | `native/solana/sign-transaction`                 |

- `native` omitted = all off. When present every key is required except `solana.sign_in`, `evm.sign_intent`, `solana.sign_intent`, `solana.sign_transfer`. Empty list = off.
- Lists: up to 256 unique NEAR accounts (`near.sign_message`, `near.call`), up to 256 unique lowercase hosts with port (`solana.sign_in`), up to 64 domain entries unique by domain (`evm.sign_typed_data`).
- `intents.near` and `intents.far` can never be listed for the NEAR key (`validation_failed`).
- Every grant can use an enabled method. Changing `native` is on-chain (NEAR owner signs `nep366`), cooldown applies; works once `APPLIED` and `provider_policy_synced`.

## What applies

| Rule                                                  | Native requests                                                                                                                                                               |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `native` switch                                       | Yes                                                                                                                                                                           |
| Live grant, applied policy, `frozen`                  | Yes                                                                                                                                                                           |
| `destinations`                                        | NEAR transfer and call deposit (as `withdraw` on chain `near`), `solana/sign-transfer` recipient (as `withdraw` on chain `sol`). No for other routes, `sign-intent` included. |
| `sign_intent` rules                                   | `sign-intent` only, in place of `destinations`, `assets`, `limits`, `budget`                                                                                                  |
| `budget`, `timelock_ms`, `schedule`, `owner_approval` | No                                                                                                                                                                            |
| `assets`, `limits`, `max_actions_per_hour`            | NEAR transfers and calls only; the provider caps amount or deposit with the `nep141:wrap.near` `limits`, counted apart from wNEAR spends                                      |

Every native request is recorded in history (`GET /v1/agents/{agent_id}/history`) as type `native`; signatures are not stored.

## NEAR: sign a NEP-413 message

`POST /v1/agents/{agent_id}/native/near/sign-message`. A relying party issues `message`, a random 32-byte nonce and names itself as recipient; the recipient must be listed in `native.near.sign_message` (exact match, NEAR account or domain, printable ASCII up to 128 characters). Never signs a transaction or intent, never for `intents.near`/`intents.far`. No `Idempotency-Key`.

| Field       | Description                        |
| ----------- | ---------------------------------- |
| `message`   | Up to 32768 characters             |
| `recipient` | Listed relying party               |
| `nonce`     | 32 bytes base64 (44 characters)    |
| `encoding`  | Optional `utf8` (default) or `hex` |

`callback_url` is not supported. Response `200`:

```json
{
  "correlation_id": "op_...",
  "near_account_id": "AGENT_NEAR_ACCOUNT",
  "public_key": "ed25519:...",
  "signature": "base64, 64 bytes",
  "nonce": "the nonce you sent",
  "recipient": "app.example.com"
}
```

```typescript
const signature = await assistant.nativeNearSignMessage(agentId, {
  message,
  recipient: "app.example.com",
  nonce,
});
```

Relying party verifies: recipient is its own and nonce is unused; signature verifies with `public_key` over the NEP-413 payload (no callback URL); `public_key` is a full-access key of `near_account_id` at `final` (implicit account not yet on chain: account id is the key hex). Then marks the nonce used. Example verifier: https://github.com/NEAR-Intents-Agent-API/examples/tree/main/07-native-accounts

## NEAR: transfer and call

`POST …/native/near/transfer` and `POST …/native/near/call`. Need `Idempotency-Key`; answer `202` with a status of type `native`. The agent's NEAR account pays gas; it must cover deposit plus prepaid gas, else `custody_native_balance_required`.

| Transfer field | Description                                                   |
| -------------- | ------------------------------------------------------------- |
| `to`           | Receiving NEAR account; never `intents.near` or `intents.far` |
| `amount`       | yoctoNEAR string                                              |

| Call field    | Description                                     |
| ------------- | ----------------------------------------------- |
| `receiver_id` | Contract listed in `native.near.call`           |
| `method_name` | Up to 256 characters of `A-Za-z0-9_`            |
| `args`        | Optional JSON arguments                         |
| `args_base64` | Optional pre-encoded arguments; not with `args` |
| `gas`         | Optional; provider default 30 TGas              |
| `deposit`     | Optional yoctoNEAR, default `0`                 |

Max request 65,536 bytes as JSON. Listing a token contract in `near.call` lets the agent send that token anywhere.

```typescript
const transfer = await assistant.nativeNearTransfer(agentId, {
  to: "bob.near",
  amount: "1000000000000000000000",
});
const call = await assistant.nativeNearCall(agentId, {
  receiver_id: "app.example.near",
  method_name: "register",
  args: { name: "agent" },
});
```

Settlement is read from NEAR once the provider names `details.tx_hash`: `PROCESSING` until an RPC reports execution of exactly the request; `SUCCESS` with `details.tx_hash`; `FAILED` with `native_transaction_failed` (`failure_reason`; reverted broadcasts keep `provider_status` `onchain_tx_failed`, never resent); `NEEDS_REVIEW` with `native_transaction_mismatch`, `native_transaction_unconfirmed` (unknown 30 minutes after dispatch), `native_request_unconfirmed` (provider answer lost for 10 minutes of same-key resends), `provider_review_required` or `provider_partially_failed`. On `NEEDS_REVIEW` stop polling, never resend under a new key, after resolution read status with `refresh=true`. Native transfers and calls cannot be `recover`ed.

## EVM: typed data

`POST …/native/evm/sign-typed-data` body `{ chain, typed_data: { domain, types, primaryType, message } }` (EIP-712 v4; `types.EIP712Domain` may be omitted).

| Policy field         | EIP-712 field         | Value                                                                           |
| -------------------- | --------------------- | ------------------------------------------------------------------------------- |
| `name`               | `name`                | string                                                                          |
| `version`            | `version`             | string                                                                          |
| `chain_id`           | `chainId`             | integer                                                                         |
| `verifying_contract` | `verifyingContract`   | lowercase `0x` address                                                          |
| `salt`               | `salt`                | lowercase `0x` bytes32                                                          |
| `primary_types`      | (message type filter) | optional 1-32 unique strings, 1-256 chars, case-sensitive, never `EIP712Domain` |

- Domain must equal a listed entry field for field (missing or extra field = another domain). `chainId` may be number, decimal string or hex. Addresses and salts compare lowercase.
- A sent `types.EIP712Domain` must declare exactly the domain's fields in EIP-712 order with standard types. `primaryType: "EIP712Domain"` refused. `message` at most 65536 bytes canonical JSON.
- Malformed: `validation_failed`. Well-formed but unlisted domain or disallowed `primaryType`: `native_method_denied`.
- One entry per domain. `primary_types` narrows the message type, never its fields (Hyperliquid `HyperliquidSignTransaction` domain with `primary_types: ["HyperliquidTransaction:Withdraw"]` still allows any destination and amount).
- Typed data can authorize EIP-3009 transfers and EIP-2612 permits of anything at the address.

```typescript
const signed = await assistant.nativeEvmSignTypedData(agentId, {
  chain: "hyperevm",
  typed_data: { domain, types, primaryType: "Agent", message },
});
```

## EVM and Solana: messages and transactions

| Route                            | Switch                    | Body                                                                                                                                                             |
| -------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `native/evm/sign-message`        | `evm.sign_message`        | `{ chain, message, encoding? }`, EIP-191 `personal_sign`; `encoding` `utf8` or `hex`                                                                             |
| `native/evm/sign-transaction`    | `evm.sign_transaction`    | `{ chain, unsigned_tx }`: `0x`-hex serialized unsigned EIP-2718 typed or EIP-155 legacy tx whose chain id matches `chain` (e.g. viem `serializeTransaction(tx)`) |
| `native/solana/sign-message`     | `solana.sign_message`     | `{ message, encoding? }`, off-chain message; `utf8`, `hex` or `base64`. Bytes that parse as a Solana transaction message are refused.                            |
| `native/solana/sign-transaction` | `solana.sign_transaction` | `{ unsigned_tx }`: base64 legacy or v0 transaction message (`versionedTx.message.serialize()`), at most 1232 bytes                                               |

- `sign_transaction` gives full control of the address. Nothing is broadcast.
- Both `sign-message` routes refuse NEAR Intents payloads with `intents_payload_use_sign_intent` (403); a deployment can turn that refusal off, in which case `evm.sign_message` amounts to full control of the key's NEAR Intents account. `solana.sign_message` signs any other bytes including 32-byte digests, so it amounts to full control of that key's NEAR Intents account regardless.

## EVM and Solana: sign NEAR Intents payloads (`sign-intent`)

`POST …/native/evm/sign-intent` and `POST …/native/solana/sign-intent`, body `{ payload, one_click_quotes? }`. Authorizes a NEAR Intents `transfer` from the key's own Intents account. No `Idempotency-Key`. The Agent API only signs; you publish.

Freeze warning: a payload signed before a freeze stays publishable until its `deadline` (up to 96 hours for one paying only 1Click deposits). Sign only what you will publish at once.

Rules (`evm.sign_intent` / `solana.sign_intent`; omitted = off):

```json
"sign_intent": {
  "receivers": ["treasury.near"],
  "one_click_deposits": true,
  "withdrawals": [{ "chain": "base", "address": "0x0000000000000000000000000000000000000001" }],
  "max_slippage_bps": 100
}
```

| Field                | Description                                                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `receivers`          | 0-256 NEAR Intents accounts a signed transfer may pay. No amount limit.                                                                                                                       |
| `one_click_deposits` | `true` lets a transfer fund a 1Click deposit address whose signed quote pays the key itself or a listed receiver inside NEAR Intents, refunding the key                                       |
| `withdrawals`        | Optional `{ chain, address }` (spelled as `destinations`, no memo): a 1Click deposit may pay out to a listed address on another chain, refunding the key. Works without `one_click_deposits`. |
| `max_slippage_bps`   | Optional 0-300, default 100: max value lost at the quote's `minAmountOut`, fees included, by 1Click's signed USD amounts                                                                      |

Payload: exact `JSON.stringify` text of `{ signer_id, verifying_contract, deadline, nonce, intents }`, no whitespace, no repeated or unknown keys.

- `intents`: only `transfer` intents (`intent`, `receiver_id`, `tokens`, optional `memo`, `msg`, `min_gas`) or none; else `intents_type_forbidden`.
- `signer_id`: lowercase `0x` EVM address, or lowercase hex of the Solana key; else `intents_signer_mismatch`.
- `verifying_contract`: `intents.near` or `intents.far`; no receiver may be either (`intents_contract_forbidden`).
- `deadline`: RFC 3339 UTC ending `Z`, ahead and at most 300 s after the API clock (96 hours if it pays only 1Click deposits); else `intents_deadline_invalid`.
- `nonce`: base64 of 32 bytes.
- Every `receiver_id` must be a listed receiver or one of at most 2 1Click deposit addresses with a valid quote in `one_click_quotes`; else `policy_destination_denied`.
- Other malformed fields: `intents_payload_invalid` (400) with `source.pointer`.

1Click quote checks (each quote is the unchanged `POST /v0/quote` answer, `dry: false`), verified offline against 1Click's quote key `ed25519:reYaWhvwu8Jzo3WUM3zhn6VrhuMEF4eADL17qtRVifc`:

- valid signature and live (else `policy_destination_denied`); quote for an address the payload does not pay, or two quotes for one address: `validation_failed` (`/one_click_quotes/{i}/quote/depositAddress`);
- pays the `signer_id` or a listed receiver inside NEAR Intents (with `one_click_deposits`), or a listed `withdrawals` address on the chain 1Click lists for `destinationAsset` (`recipientType` `DESTINATION_CHAIN`); token listing unreadable: `provider_unavailable`;
- `refundTo` is the `signer_id`; `refundType` and `depositType` equal the contract's account type: `INTENTS` for `intents.near`, `CONFIDENTIAL_INTENTS` for `intents.far`;
- no `rebates`, `customRecipientMsg`, `virtualChainRecipient`, `virtualChainRefundRecipient`;
- loss at `minAmountOut` within `max_slippage_bps` (request slippage clearly below the cap, e.g. 50 under 100);
- paid by one transfer of exactly `amountIn` of `originAsset`, due no later than the quote's `deadline`. On `intents.far` the token is `imt:51e8f94d77b5e90dc9852ca6113771e11e8382ce69473a75e313e41665de7cbe:<originAsset>`.

One-off payouts (OpenAPI only): the owner can allow one deposit outside `receivers` and `withdrawals` with a `payout_authorize` owner intent (see `owner-signing.md`) and you send its `correlation_id` as `payout_authorization_id`. One deposit in the payload must then match exactly: the quote's `originAsset`, `destinationAsset` and `recipientType` equal, `recipient` equal (canonical spelling, on the chain 1Click lists `destination_asset` on), `amountIn` at most `amount_in`, `minAmountOut` at least `min_amount_out` (else `policy_destination_denied` at `/payout_authorization_id`). Quote signature, refund, deposit type, `max_slippage_bps` and payment checks still apply. The payload `deadline` must not be later than `valid_until` (`intents_deadline_invalid` at `/payload/deadline`). An unknown, unsigned, reused, expired, other-key or previous-owner authorization is `payout_authorization_invalid`.

End to end: owner enables `sign_intent` and waits for `provider_policy_synced`; get a 1Click quote (`POST /v0/quote`, `dry: false`, `refundTo` = `signer_id`); call 1Click `POST /v0/generate-intent` with `signerId` and `standard` `erc191` (EVM) or `raw_ed25519` (Solana); send `intent.payload` unchanged plus the quote to the Agent API; publish `signed_data` to 1Click `POST /v0/submit-intent` (`type: "swap_transfer"`), to `intents.near` `execute_intents`, or a solver relay. See the `near-intents-1click-api` skill.

```typescript
const { signed_data } = await assistant.nativeEvmSignIntent(agentId, {
  payload: intent.payload,
  one_click_quotes: [quote],
});
```

Plain transfer to a listed receiver:

```typescript
import { randomBytes } from "node:crypto";

const wallet = await api.getWallet(agentId);
const payload = JSON.stringify({
  signer_id: wallet.evm_account_id!.toLowerCase(),
  verifying_contract: "intents.near",
  deadline: new Date(Date.now() + 120_000).toISOString(),
  nonce: randomBytes(32).toString("base64"),
  intents: [
    { intent: "transfer", receiver_id: "treasury.near", tokens: { "nep141:usdc.near": "1000000" } },
  ],
});
const { signed_data } = await assistant.nativeEvmSignIntent(agentId, { payload });
```

`signed_data` forms: `{ "standard": "erc191", "payload": "…", "signature": "secp256k1:<base58>" }` (EVM, `r‖s‖v`, `v` 0 or 1; answer `chain` is `ethereum`) and `{ "standard": "raw_ed25519", "payload": "…", "public_key": "ed25519:<base58>", "signature": "ed25519:<base58>" }` (Solana). The API verifies the signature against the agent's key before answering; otherwise `provider_signature_invalid` (502).

## Solana: sign in (SIWS)

`POST …/native/solana/sign-in`; domain must be listed in `native.solana.sign_in` (lowercase host with port, exact). The API writes the message itself (wallet standard `createSignInMessageText`).

| Field             | Description                                                                   |
| ----------------- | ----------------------------------------------------------------------------- |
| `domain`          | Required, listed                                                              |
| `statement`       | Optional, one line printable ASCII                                            |
| `uri`             | Optional `https` URI on `domain`                                              |
| `version`         | Optional `1`                                                                  |
| `chain_id`        | Optional `mainnet` or `solana:mainnet`                                        |
| `nonce`           | Required, 8-64 letters and digits                                             |
| `issued_at`       | Required RFC 3339 UTC within 300 s of the API clock                           |
| `expiration_time` | Required, ahead, at most 10 minutes after `issued_at`; re-read before release |

`not_before`, `request_id`, `resources` not taken. Bad fields: `validation_failed`; unlisted domain: `native_method_denied`. Answer adds `signed_message` (exact text signed); give the relying party its UTF-8 bytes, `signature` and `account_id`.

```typescript
const login = await assistant.nativeSolanaSignIn(agentId, {
  domain: "app.example.com",
  statement: "Sign in to Example",
  uri: "https://app.example.com",
  version: "1",
  chain_id: "mainnet",
  nonce: "kR3x9aPq7Lm2",
  issued_at: new Date().toISOString(),
  expiration_time: new Date(Date.now() + 5 * 60_000).toISOString(),
});
```

## Solana: sign one transfer

`POST …/native/solana/sign-transfer` `{ unsigned_tx, recipient }`, needs `native.solana.sign_transfer: true`. `recipient` judged against `destinations` as a `withdraw` on chain `sol`, no memo. Nothing broadcast. Message must be legacy or v0 with no address lookup tables; signed by the agent only (also fee payer), no duplicate accounts; exactly one System Program `Transfer` to `recipient` or one SPL Token / Token-2022 `TransferChecked` into `recipient`'s associated token account. Allowed extras: one ATA `CreateIdempotent` paid by the agent, one compute unit limit and one compute unit price with priority fee at most 1,000,000 lamports. Anything else: `solana_transaction_forbidden` (403). Amounts, `assets`, `limits` and `budget` are not checked yet.

## Signature answer (EVM and Solana routes)

`200`, no `Idempotency-Key`, nothing to poll. The signing call is the only place a signature is returned (status and history show `signature: null`).

```json
{ "correlation_id": "op_...", "chain": "hyperevm", "account_id": "0x...", "signature": "0x..." }
```

| Field            | Description                                                    |
| ---------------- | -------------------------------------------------------------- |
| `correlation_id` | History record, type `native`                                  |
| `chain`          | EVM chain or `solana`                                          |
| `account_id`     | Signing address                                                |
| `signature`      | EVM `0x`-hex 65-byte `r‖s‖v` lowercase; Solana base58 64 bytes |
| `signed_data`    | `sign-intent` only                                             |
| `signed_message` | `solana/sign-in` only                                          |

## History details (type `native`)

`method` (`near_sign_message`, `near_transfer`, `near_call`, `evm_sign_typed_data`, `evm_sign_message`, `evm_sign_intent`, `evm_sign_transaction`, `solana_sign_in`, `solana_sign_message`, `solana_sign_intent`, `solana_sign_transfer`, `solana_sign_transaction`), `chain`, `account_id`, `target`, `amount`, `method_name`, `primary_type`, `domain`, `message_json`, `request_sha256`, `signature` (always `null`), `tx_hash`, `provider_request_id`, `provider_status`, `failure_reason`.

## Turning off, freeze, delete

Remove entries, set `false`, or omit `native` (on-chain change). Freeze stops every native route (`wallet_frozen`) but cannot recall returned signatures or signed `sign-intent` payloads. Deleting the agent does not sweep EVM or Solana funds, and native NEAR goes to the sponsor: move them first.

## Errors

`signing_recipient_forbidden` is checked first.

| Code                                            | HTTP                    | Meaning                                                                                                                        |
| ----------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `agent_grant_required`                          | 403                     | No live grant                                                                                                                  |
| `policy_not_ready`                              | 409                     | Policy revision not in force                                                                                                   |
| `wallet_frozen`                                 | 409                     | Agent frozen                                                                                                                   |
| `native_method_denied`                          | 403                     | Method off, or contract, EIP-712 domain, SIWS domain or `primaryType` not listed                                               |
| `signing_policy_denied`                         | 403                     | `near/sign-message` recipient not listed                                                                                       |
| `signing_recipient_forbidden`                   | 403                     | Recipient is `intents.near` or `intents.far`                                                                                   |
| `native_contract_forbidden`                     | 403                     | Transfer to or call of `intents.near` or `intents.far`                                                                         |
| `policy_destination_denied`                     | 403                     | NEAR transfer, call deposit or Solana transfer recipient not allowed; for `sign-intent`, receiver not allowed or quote invalid |
| `intents_payload_invalid`                       | 400                     | Payload not canonical JSON of the required shape                                                                               |
| `intents_deadline_invalid`                      | 400                     | Bad, past or too-far deadline                                                                                                  |
| `intents_type_forbidden`                        | 403                     | Non-`transfer` intent                                                                                                          |
| `intents_signer_mismatch`                       | 403                     | `signer_id` is not the key's Intents account                                                                                   |
| `intents_contract_forbidden`                    | 403                     | Bad `verifying_contract` or receiver is a NEAR Intents contract                                                                |
| `intents_payload_use_sign_intent`               | 403                     | NEAR Intents payload sent to a `sign-message` route                                                                            |
| `solana_transaction_forbidden`                  | 403                     | Not exactly one allowed transfer                                                                                               |
| `provider_signature_invalid`                    | 502                     | Provider signature did not verify; discarded                                                                                   |
| `provider_unavailable`, `provider_rate_limited` | 503, 429                | `sign-intent` could not read 1Click's token listing                                                                            |
| `custody_native_balance_required`               | (see status-and-errors) | NEAR account cannot cover deposit plus gas                                                                                     |
| `insufficient_balance`                          | 409                     | NEAR account does not cover transfer or deposit                                                                                |
| `idempotency_conflict`                          | 409                     | Same key, different body                                                                                                       |
| `authorization_stale`                           | 409                     | Grant, key, owner or policy changed in flight; send again                                                                      |
| `rate_limited`                                  | 429                     | Too many signatures; retry after `Retry-After`                                                                                 |
