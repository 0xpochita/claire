# Confidential Swaps, User Auth and Account Endpoints

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/confidential-swaps.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/authentication.md, https://docs.near-intents.org/api-reference/user-auth/authenticate-user-with-signed-data.md, https://docs.near-intents.org/api-reference/user-auth/refresh-access-token.md, https://docs.near-intents.org/api-reference/account/get-user-token-balances.md, https://docs.near-intents.org/api-reference/account/get-transaction-history.md, https://1click.chaindefuser.com/docs/v0/openapi.yaml

Confidential Intents is a private settlement layer on top of NEAR Intents. Swaps settle on the **NEAR private
shard** instead of NEAR mainnet. Deposits and withdrawals on public chains remain public transactions.

## Two integration paths

| Path                               | Who                                                                    | How                                                                                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foreign-to-foreign (most partners) | Users deposit and receive on external chains                           | Normal `ORIGIN_CHAIN` → `DESTINATION_CHAIN` quote plus `confidentiality: "basic"` or `"advanced"`. No `CONFIDENTIAL_INTENTS` types, no signed intents |
| Embedded account / wallet          | Funds already in a user's Confidential Intents balance (e.g. near.com) | Set `depositType`, `recipientType` and/or `refundType` to `CONFIDENTIAL_INTENTS` and fund via signed intent execution (`signed-intent-execution.md`)  |

> Warning: for foreign-to-foreign swaps, confidentiality covers the swap, **not** the deposit and payout. The
> origin deposit and destination payout are public, usually close in time and similar in value, so an observer
> can often pair them. Do not present this mode as making deposits and withdrawals unlinkable (Terms of Service §7.1).

```json
{
  "dry": false,
  "swapType": "EXACT_INPUT",
  "originAsset": "nep141:wrap.near",
  "depositType": "ORIGIN_CHAIN",
  "destinationAsset": "nep141:arb-0x912ce59144191c1204e64559fe8253a0e49e6548.omft.near",
  "amount": "100000000000000000000000",
  "recipient": "0xYourArbitrumAddress",
  "recipientType": "DESTINATION_CHAIN",
  "refundTo": "your-account.near",
  "refundType": "ORIGIN_CHAIN",
  "confidentiality": "basic",
  "deadline": "2025-01-01T00:00:00.000Z"
}
```

`confidentiality` enum: `public` (default), `basic`, `advanced`. The docs do not describe the difference between
`basic` and `advanced`.

`CONFIDENTIAL_INTENTS` rules:

- `depositType: CONFIDENTIAL_INTENTS`: `depositAddress` is a Confidential Intents account id. Fund it with a
  signed transfer intent only. Direct token transfers are not supported.
- `refundType` / `recipientType: CONFIDENTIAL_INTENTS`: 1Click settles via signed transfer intent, not direct transfer.
- Not supported with `FLEX_INPUT`. `chainDepositAddresses` are not available on the confidential rail yet.
- `rebates` recipients are Confidential Intents accounts.
- Limit orders always run as confidential swaps (`limit-orders.md`).

## User-Session tokens

The partner JWT authenticates your integration only. Reading a user's private balances or confidential history
requires a **User-Session** token proving the account owner (an end user, or a solver checking its own balance)
controls the account.

### POST /v0/auth/authenticate

No auth header. Body: `{ "signedData": <MultiPayload> }`. The wallet signs an **empty intent** (`"intents": []`),
which proves ownership and moves no tokens.

`signer_id` per wallet:

| Wallet   | `standard`    | `signer_id`                                                                                             |
| -------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| NEAR     | `nep413`      | NEAR account id. Register the public key on `intents.near` with `add_public_key` first                  |
| Ethereum | `erc191`      | Address, lowercase                                                                                      |
| Solana   | `raw_ed25519` | Hex of the address bytes (64 hex chars). `public_key` is `ed25519:` + base58 address                    |
| TRON     | `tip191`      | `0x` + 20-byte address (drop leading `41` byte)                                                         |
| TON      | `ton_connect` | Ed25519 public key as 64 lowercase hex chars                                                            |
| Stellar  | `sep53`       | Hex of raw 32-byte public key (no version byte or checksum). Not the `G...` address                     |
| Passkey  | `webauthn`    | P-256: `0x` + last 20 bytes of `keccak256(bytes("p256") ++ public key)`. Ed25519: hex of the public key |

Nonce rules:

- Must be a **versioned nonce**. With the SDK use `intentBuilder().setNonceRandomBytes(VersionedNonceBuilder.createTimestampedNonceBytes(new Date()))`.
  It writes the current time into the first 8 bytes and loads the salt from `intents.near` (production salt `e110f317`).
- Manual layout: inner 15-byte nonce `[start time: 8 bytes little-endian, ns since Unix epoch][7 random bytes]`,
  wrapped with the 4-byte salt. Set the start time to now.
- Start time more than 5 minutes off returns `timestamp validation failed`. A random 32-byte nonce returns `invalid nonce`.
- `intents.near` `simulate_intents` does not check this timestamp, so a hand-built nonce can pass simulation and still fail here.

Signatures are `ed25519:<base58>` or `secp256k1:<base58>`. For `erc191`/`tip191`, map recovery byte `27`/`28` to
`0`/`1`. `signature verification failed` is returned when `simulate_intents` rejects the payload, for example
because of a mismatched `signer_id`, an unnormalized recovery byte, or a signed string that differs from the submitted one.

NEAR example:

```bash
curl -X POST https://1click.chaindefuser.com/v0/auth/authenticate \
  -H "Content-Type: application/json" \
  -d '{
    "signedData": {
      "standard": "nep413",
      "payload": {
        "recipient": "intents.near",
        "nonce": "YOUR_VERSIONED_NONCE",
        "message": "{\"deadline\":\"2026-09-30T09:00:00.000Z\",\"intents\":[],\"signer_id\":\"your-account.near\"}"
      },
      "public_key": "ed25519:YOUR_PUBLIC_KEY",
      "signature": "ed25519:YOUR_SIGNATURE"
    }
  }'
```

EVM example with the SDKs:

```typescript
import {
  createIntentSignerViem,
  IntentsSDK,
  VersionedNonceBuilder,
} from "@defuse-protocol/intents-sdk";
import { UserAuthService } from "@defuse-protocol/one-click-sdk-typescript";
import { privateKeyToAccount } from "viem/accounts";

const signer = createIntentSignerViem({
  signer: privateKeyToAccount(privateKey),
});

const sdk = new IntentsSDK({ referral: "your-integration", env: "production" });
const { signed } = await sdk
  .intentBuilder()
  .setDeadline(new Date(Date.now() + 5 * 60_000))
  .setNonceRandomBytes(VersionedNonceBuilder.createTimestampedNonceBytes(new Date()))
  .buildAndSign(signer);

const auth = await UserAuthService.authenticate({ signedData: signed });
```

For NEAR, use `createIntentSignerNEP413({ accountId, signMessage })`. Its `signMessage` callback returns
`{ publicKey, signature }` with a base64 signature, and the helper encodes it as `ed25519:` base58. Other payload
shapes:

- `erc191`, `tip191`, `raw_ed25519`, `sep53`: string `payload` = `{"signer_id":"...","verifying_contract":"intents.near","deadline":"...","nonce":"...","intents":[]}`.
  `erc191` and `tip191` have no `public_key`.
- `ton_connect`: `address`, `domain`, `timestamp`, `payload: { type: "text", text: <intent JSON> }`, `public_key`, `signature`.
- `webauthn`: string `payload`, `public_key: "p256:..."`, `signature: "p256:..."`, `client_data_json`, `authenticator_data`.
- Some TRON wallets reject short messages. near.com adds `message_size_validation` and pretty-prints with a 2-space indent. Submit exactly what the wallet signed.

Response:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresIn": 3600,
  "refreshExpiresIn": 2592000
}
```

Errors: `400` invalid signed data, `401` signature verification failed. Store `refreshToken` securely, because
anyone holding it can mint access tokens until it expires.

### POST /v0/auth/refresh

```bash
curl -X POST https://1click.chaindefuser.com/v0/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{ "refreshToken": "YOUR_REFRESH_TOKEN" }'
```

Returns `{ accessToken, expiresIn }`. `refreshToken` does **not** rotate. Reuse it until `refreshExpiresIn`.
`401` for an invalid or expired refresh token.

## GET /v0/account/balances

Header `Authorization: Bearer <accessToken>`. Query `tokenIds` (comma-separated, optional; empty returns all
non-zero balances).

```json
{
  "balances": [
    { "tokenId": "nep141:wrap.near", "available": "1000000000000000000000000", "source": "private" }
  ]
}
```

`401` for an invalid or expired session.

## GET /v0/account/history

Header `Authorization: Bearer <accessToken>`. Public and confidential history, **invite-only** (`403` otherwise).

| Query            | Notes                                                                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prevCursor`     | From a previous response, fetches older items. Not combined with `nextCursor`                                                                                     |
| `nextCursor`     | From a previous response, polls for newer items                                                                                                                   |
| `status`         | Array of `PENDING_DEPOSIT, INCOMPLETE_DEPOSIT, PROCESSING, SUCCESS, REFUNDED, FAILED`                                                                             |
| `limit`          | 1-100, default 20                                                                                                                                                 |
| `depositAddress` | Filter                                                                                                                                                            |
| `depositMemo`    | Only effective with `depositAddress`                                                                                                                              |
| `search`         | Deposit address, recipient, sender or tx hash                                                                                                                     |
| `depositType`    | Array of `ORIGIN_CHAIN, INTENTS, CONFIDENTIAL_INTENTS, null`. Index-aligned with `recipientType` and `refundType`. `"null"` is a wildcard. Multiple values are OR |
| `recipientType`  | Array of `DESTINATION_CHAIN, INTENTS, CONFIDENTIAL_INTENTS, null` (index-aligned)                                                                                 |
| `refundType`     | Array of `ORIGIN_CHAIN, INTENTS, CONFIDENTIAL_INTENTS, null` (index-aligned)                                                                                      |

First request: omit both cursors. Response `{ items[], nextCursor?, prevCursor? }`. When paging older items, fewer
than `limit` items means you have reached the end. Newer items can always appear later.

Item fields: `status`, `depositType`, `recipientType`, `createdAt`, `depositAddress`, `depositMemo` (nullable),
`originAsset`, `amountInFormatted`, `amountInUsd`, `destinationAsset`, `amountOutFormatted`, `amountOutUsd`,
`recipient`, `quoteTransactions[{ sender, txHash }]`, `refundTo`, `refundType`, `refundReason` (nullable),
`refundedAmountFormatted`, `refundedAmountUsd`, `refundFee` (nullable), `refundFeeFormatted`. Required:
`status, depositType, recipientType, createdAt, depositAddress, depositMemo, refundType`.
