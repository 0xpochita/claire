# Signing Intents

Source: https://docs.near-intents.org/integration/verifier-contract/signing-intents.md, https://docs.near-intents.org/integration/verifier-contract/intent-types-and-execution.md

Intents must be signed before they are passed to `execute_intents` or `simulate_intents`. Each signed item is one variant of the `MultiPayload` enum (https://near.github.io/intents/defuse_core/payload/multi/enum.MultiPayload.html), selected by `standard`. Every public key registered to an account can sign for it (`account-abstraction.md`).

## Encoding requirements

| Curve     | Public key              | Signature                    |
| --------- | ----------------------- | ---------------------------- |
| Ed25519   | 32 bytes                | 64 bytes                     |
| Secp256k1 | 64 bytes (uncompressed) | 65 bytes (`r \|\| s \|\| v`) |
| P256      | 64 bytes (uncompressed) | 64 bytes (`r \|\| s`)        |

- Compressed public keys are not supported for ECDSA curves (Secp256k1, P256). Use raw 64-byte `x || y` without prefix byte.
- Signatures are raw concatenated bytes, not DER.
- String form is `<curve>:<base58>`, e.g. `ed25519:...`, `secp256k1:...`, `p256:...`.

## Standards overview

| `standard`    | Wallet ecosystem           | Payload form                            | `public_key` field |
| ------------- | -------------------------- | --------------------------------------- | ------------------ |
| `nep413`      | NEAR wallets               | Object: `recipient`, `nonce`, `message` | Yes                |
| `erc191`      | Ethereum (MetaMask)        | JSON string                             | No (recovered)     |
| `tip191`      | TRON                       | JSON string                             | No (recovered)     |
| `raw_ed25519` | Solana (Phantom)           | JSON string                             | Yes                |
| `webauthn`    | Passkeys (Ed25519 or P256) | JSON string                             | Yes                |
| `ton_connect` | TON                        | Object: `type`, `text`                  | Yes                |
| `sep53`       | Stellar                    | JSON string                             | Yes                |

For every "JSON string" standard the string is the full payload: `signer_id`, `verifying_contract`, `deadline`, `nonce`, `intents` (`intent-types.md`). For `nep413` the `message` contains `signer_id`, `deadline`, `intents`, while the nonce and contract go in `payload.nonce` and `payload.recipient`.

The docs define the submitted shapes but not the exact bytes each wallet hashes and signs; that follows each external standard (linked below). To support other key or signature types, contact the NEAR Intents team on Telegram (https://t.me/near_intents).

## NEP-413

Standard: https://github.com/near/NEPs/blob/master/neps/nep-0413.md

| Field               | Description                                                           |
| ------------------- | --------------------------------------------------------------------- |
| `standard`          | `"nep413"`                                                            |
| `payload.recipient` | Contract address (`intents.near`). Prevents replay on other contracts |
| `payload.nonce`     | Base64 256-bit nonce                                                  |
| `payload.message`   | Serialized JSON with `signer_id`, `deadline`, `intents`               |
| `public_key`        | `ed25519:<base58>`                                                    |
| `signature`         | `ed25519:<base58>`                                                    |

```json
{
  "standard": "nep413",
  "payload": {
    "recipient": "intents.near",
    "nonce": "Vij2xgAlKBKzgNPJFViEQRgYyS7p2NEiYTTY4XmT8go=",
    "message": "{\"deadline\":\"2025-05-21T10:34:04.254392Z\",\"intents\":[{\"intent\":\"transfer\",\"receiver_id\":\"bob.near\",\"tokens\":{\"nep141:usdc.near\":\"10\"}}],\"signer_id\":\"alice.near\"}"
  },
  "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
  "signature": "ed25519:2ns3eCikZFxFA6e9ApunuDG4XwJUPrB8q82fYViBKjheqiDYcCmLN9RnB9NhoEvCdNoS3L3qYD9FAnKd7UkTnuij"
}
```

## ERC-191

Standard: https://eips.ethereum.org/EIPS/eip-191

| Field       | Description                                                         |
| ----------- | ------------------------------------------------------------------- |
| `standard`  | `"erc191"`                                                          |
| `payload`   | Serialized JSON payload string. `signer_id` is the Ethereum address |
| `signature` | `secp256k1:<base58>`                                                |

- No `public_key`: it is recovered from the signature and data.
- Ethereum clients shift the recovery byte `v` by chain ID. The Verifier expects `v` in `{0, 1}`; normalize before submitting.

```json
{
  "standard": "erc191",
  "payload": "{\"signer_id\":\"0xca67C1Bb3FD69857E5edaF6aA1c65371bF46A464\",\"verifying_contract\":\"intents.near\",\"deadline\":\"2025-05-26T13:24:16.983Z\",\"nonce\":\"Vij2xgAlKBKzwGNqwogWQxiy87p9jW5Omfg+L9bXBDw=\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:usdc.near\":\"-1000\",\"nep141:usdt.near\":\"1000\"}},{\"intent\":\"ft_withdraw\",\"token\":\"usdt.near\",\"receiver_id\":\"bob.near\",\"amount\":\"1000\"}]}",
  "signature": "secp256k1:BoR53NKKJ2GfP8bETk427Xav8VMpUcZovLzXeq2EsUD7NnPH2sSmxWFEkDUrguJHHkiu3GwEQxxMo2Rm2ZTDHFygU"
}
```

## TIP-191

Standard: https://github.com/tronprotocol/tips/blob/master/tip-191.md (fully compatible with ERC-191)

| Field       | Description                                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `standard`  | `"tip191"`                                                                                                                                           |
| `payload`   | Serialized JSON payload string. For a TRON wallet, `signer_id` is `0x` plus the 20-byte address (drop the leading `41` byte from the base58 address) |
| `signature` | `secp256k1:<base58>`                                                                                                                                 |

No `public_key` field; same `v` normalization as ERC-191. The docs give no full example.

## Raw Ed25519

Used by Phantom for Solana off-chain message signing (https://docs.phantom.com/solana/signing-a-message).

| Field        | Description                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `standard`   | `"raw_ed25519"`                                                                                                                                                                            |
| `payload`    | Serialized JSON payload string; `deadline` ISO 8601. Solana wallet: `signer_id` = hex of the address bytes, `public_key` = `ed25519:` + base58 address. Named NEAR account: its account id |
| `public_key` | `ed25519:<base58>`                                                                                                                                                                         |
| `signature`  | `ed25519:<base58>`                                                                                                                                                                         |

```json
{
  "standard": "raw_ed25519",
  "payload": "{\"signer_id\":\"alice.near\",\"verifying_contract\":\"intents.near\",\"deadline\":\"2024-11-19T16:53:39.000Z\",\"nonce\":\"Vij2xgAlKBKzwGNqwogWQxi9ZuGDNBXlmdy9g3MQSMk=\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:usdc.near\":\"-1000\",\"nep141:usdt.near\":\"998\"}}]}",
  "public_key": "ed25519:9aqyNsCRrDkq9SceVRCdW1Zs9BmEP8ieJQRJim8iRLF",
  "signature": "ed25519:9RHRenkbYN6cfWXkou47sjAf1PuTc6nYM8amHADApfqio8dcMQu28cgfz6wkktBFoE8J7FsZ3rxifFdMdzTTJi6"
}
```

## WebAuthn (passkey)

Standard: https://w3c.github.io/webauthn/. Signature (https://near.github.io/intents/defuse_webauthn/enum.Signature.html) may be Ed25519 or P256 (secp256r1).

| Field                | Description                                                                    |
| -------------------- | ------------------------------------------------------------------------------ |
| `standard`           | `"webauthn"`                                                                   |
| `payload`            | Serialized JSON payload string                                                 |
| `public_key`         | `p256:<base58>` or `ed25519:<base58>`                                          |
| `signature`          | `p256:<base58>` or `ed25519:<base58>`                                          |
| `client_data_json`   | WebAuthn client data JSON with `type`, `challenge` (base64 URL-safe), `origin` |
| `authenticator_data` | Authenticator assertion data, base64 URL-safe                                  |

```json
{
  "standard": "webauthn",
  "payload": "{\"signer_id\":\"0x3602b546589a8fcafdce7fad64a46f91db0e4d50\",\"verifying_contract\":\"intents.near\",\"deadline\":\"2025-03-30T00:00:00Z\",\"nonce\":\"A3nsY1GMVjzyXL3mUzOOP3KT+5a0Ruy+QDNWPhchnxM=\",\"intents\":[{\"intent\":\"transfer\",\"receiver_id\":\"bob.near\",\"tokens\":{\"nep141:usdc.near\":\"1000\"}}]}",
  "public_key": "p256:2V8Np9vGqLiwVZ8qmMmpkxU7CTRqje4WtwFeLimSwuuyF1rddQK5fELiMgxUnYbVjbZHCNnGc6fAe4JeDcVxgj3Q",
  "signature": "p256:3KBMZ72BHUiVfE1ey5dpi3KgbXvSEf9kuxgBEax7qLBQtidZExxxjjQk1hTTGFRrPvUoEStfrjoFNVVW4Abar94W",
  "client_data_json": "{\"type\":\"webauthn.get\",\"challenge\":\"4cveZsIe6p-WaEcL-Lhtzt3SZuXbYsjDdlFhLNrSjjk\",\"origin\":\"https://defuse-widget-git-feat-passkeys-defuse-94bbc1b2.vercel.app\"}",
  "authenticator_data": "933cQogpBzE3RSAYSAkfWoNEcBd3X84PxE8iRrRVxMgdAAAAAA=="
}
```

The docs do not say how `challenge` is derived from the payload.

## TonConnect

Standard: https://docs.tonconsole.com/academy/sign-data

| Field          | Description                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------ |
| `standard`     | `"ton_connect"`                                                                                  |
| `address`      | TON wallet address                                                                               |
| `domain`       | Domain of the signing request                                                                    |
| `timestamp`    | ISO 8601 timestamp of the signing request                                                        |
| `payload.type` | `"text"`                                                                                         |
| `payload.text` | Serialized JSON payload string. For a TON wallet, `signer_id` is the 64-character hex public key |
| `public_key`   | `ed25519:<base58>`                                                                               |
| `signature`    | `ed25519:<base58>`                                                                               |

```json
{
  "standard": "ton_connect",
  "address": "EXvSRnDlYHziOJRm1MqGLgQB3EN7319eZLYWVinpoPv7LkBd",
  "domain": "example.com",
  "timestamp": "2025-01-01T00:00:00Z",
  "payload": {
    "type": "text",
    "text": "{\"signer_id\":\"alice.near\",\"verifying_contract\":\"intents.near\",\"deadline\":\"2025-05-26T15:19:43.617898Z\",\"nonce\":\"ZnbiFf4tP4cn65XLuZ6T1H6/Vr3o6ucNftdx3pInLnc=\",\"intents\":[{\"intent\":\"ft_withdraw\",\"token\":\"usdc.near\",\"receiver_id\":\"bob.near\",\"amount\":\"1000\"}]}"
  },
  "public_key": "ed25519:G4HVCaJg9vZb2srcLoWxR9grQ3tGLNFMVrZBhTtBi4Q1",
  "signature": "ed25519:5cwYdTNeGy1mApo9RNor9hSXvcG6GbvVm6di6kuf4frnARtVWRpJoPtvFKHMbt7uDGDtgFfn6bPDFGPK5jamqBwC"
}
```

## SEP-53

Standard: https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md (Stellar arbitrary message signing)

| Field        | Description                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `standard`   | `"sep53"`                                                                                                                                                |
| `payload`    | Serialized JSON payload string; `deadline` ISO 8601. Stellar wallet: `signer_id` = hex of the raw 32-byte public key. Named NEAR account: its account id |
| `public_key` | `ed25519:<base58>`                                                                                                                                       |
| `signature`  | `ed25519:<base58>`                                                                                                                                       |

```json
{
  "standard": "sep53",
  "payload": "{\"signer_id\":\"alice.near\",\"verifying_contract\":\"intents.near\",\"deadline\":\"2025-05-26T13:24:16.983Z\",\"nonce\":\"Vij2xgAlKBKzwGNqwogWQxiy87p9jW5Omfg+L9bXBDw=\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:usdc.near\":\"-1000\",\"nep141:usdt.near\":\"1000\"}}]}",
  "public_key": "ed25519:9aqyNsCRrDkq9SceVRCdW1Zs9BmEP8ieJQRJim8iRLF",
  "signature": "ed25519:9RHRenkbYN6cfWXkou47sjAf1PuTc6nYM8amHADApfqio8dcMQu28cgfz6wkktBFoE8J7FsZ3rxifFdMdzTTJi6"
}
```

The `sep53` and `raw_ed25519` examples in the docs share the same `public_key` and `signature` values; treat them as illustrative shapes, not verifiable signatures.

## Which account ID a signer gets

| Signer                               | `signer_id`                                          |
| ------------------------------------ | ---------------------------------------------------- |
| Named NEAR account                   | Its account id (key registered via `add_public_key`) |
| EdDSA wallets (Solana, TON, Stellar) | 64-char hex implicit account                         |
| ECDSA wallets (EVM, TRON, Cosmos)    | `0x` Ethereum-style address                          |

See `account-abstraction.md`.
