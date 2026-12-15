# Intent Types and Execution

Source: https://docs.near-intents.org/integration/verifier-contract/intent-types-and-execution.md, https://docs.near-intents.org/integration/verifier-contract/account-abstraction.md

An intent is an action on your Verifier account. Intents are submitted to `intents.near` through `execute_intents` (https://near.github.io/intents/defuse/intents/trait.Intents.html#tymethod.execute_intents) as a list of signed payloads:

```json
{ "signed": [ <MultiPayload>, <MultiPayload> ] }
```

Each `MultiPayload` is produced by one signing standard (`signing-intents.md`). The full enum of intents: https://near.github.io/intents/defuse_core/intents/enum.Intent.html. Rust `PascalCase` names become `snake_case` in JSON (`TokenDiff` -> `token_diff`).

## Ordering and atomicity

- Intents in the list execute in the order given.
- NEAR is asynchronous and sharded: cross-contract calls started by the Verifier are not guaranteed to finish in that order.
- Example failure: intent 1 is a `storage_deposit` on `usdc.near`, intent 2 withdraws to `usdc.near`. The storage deposit call may not complete before the withdrawal call is made.
- `token_diff` intents in one batch must sum to zero per token, or the whole batch fails.

## Payload

| Field                | Description                                       |
| -------------------- | ------------------------------------------------- |
| `signer_id`          | Signer account ID. The account the intents act on |
| `verifying_contract` | Contract receiving the intents (`intents.near`)   |
| `deadline`           | ISO 8601 timestamp                                |
| `nonce`              | 256-bit unique value, base64                      |
| `intents`            | Array of intents                                  |

```json
{
  "signer_id": "alice.near",
  "verifying_contract": "intents.near",
  "deadline": "2025-05-21T12:23:04.252814Z",
  "nonce": "Vij2xgAlKBKzAMcLzEqKQRhRHXp3ThAEFTYtBmfhzvE=",
  "intents": [
    {
      "intent": "transfer",
      "receiver_id": "bob.near",
      "tokens": { "nep141:wrap.near": "10" }
    }
  ]
}
```

The intent never names the sender: the signer defines which account acts.

For `nep413`, the signed `message` contains only `signer_id`, `deadline`, `intents`; `nonce` and the contract (`recipient`) live in the NEP-413 `payload` object. Other standards sign the whole payload above as one JSON string.

## Nonce

- 32 bytes, base64. Must be unique per account (replay protection).
- Documented structure: `[4-byte salt][28-byte unique data]`. Salt must match the current contract salt; unique data may be random or sequential but never reused for the same account.
- The salt rotates periodically. Fetch it before building intents. A nonce is valid only if its embedded salt matches one of the salts in the contract's registry.
- Details: https://github.com/near/intents/tree/main/defuse#nonces and https://github.com/near/intents/tree/main/defuse#salt.

Get the salt via `simulate_intents` (`state.current_salt`) or the `current_salt` view method:

```bash
curl -s <NEAR_RPC_URL> \
  -H 'Content-Type: application/json' \
  -d '{
    "jsonrpc": "2.0",
    "id": "dontcare",
    "method": "query",
    "params": {
      "request_type": "call_function",
      "finality": "final",
      "account_id": "intents.near",
      "method_name": "current_salt",
      "args_base64": "e30="
    }
  }' | jq -r '.result.result | implode'
```

Returns a hex string of the 4-byte salt, e.g. `"252812b3"`.

Doc gap: the recent example nonces in the docs (`Vij2xgAlKBKz...`) decode to hex `5628f6c6` `00` `252812b3` followed by 23 more bytes, i.e. a 5-byte prefix then the salt, not salt-first as the text states. This matches the "versioned nonce" format described on GitHub. Check the GitHub nonce docs for the exact layout and validate with `simulate_intents` before executing.

## Signed intent (NEP-413 example)

`message` is the payload serialized as a single line with escaped quotes. `recipient` prevents replay against other copies of the Verifier.

```json
{
  "standard": "nep413",
  "payload": {
    "recipient": "intents.near",
    "nonce": "Vij2xgAlKBKzgNPJFViEQRiSQad02gXP6pv9IQRCFeg=",
    "message": "{\"deadline\":\"2025-05-21T10:34:04.254392Z\",\"intents\":[{\"intent\":\"transfer\",\"receiver_id\":\"bob.near\",\"tokens\":{\"nep141:usdc.near\":\"10\"}}],\"signer_id\":\"alice.near\"}"
  },
  "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
  "signature": "ed25519:2o7Cg7N8bEAKtEDbC9Nja8Ks1bJ9Nunh5Ems51G8oV6n96ckUVFeT81vr3TouE47R24HJSrLyxdeBEbvWeuizVBZ"
}
```

All doc examples use the same test key `ed25519:C3jX...`; real signers use their own keys.

## Available intents

### add_public_key

Adds a key that can sign intents for the account (including adding more keys). Implicit accounts already have their key added; a leaked implicit-account key must be rotated manually. Also possible by transaction (`account-abstraction.md`).

| Field        | Description                    |
| ------------ | ------------------------------ |
| `public_key` | Key to add, e.g. `ed25519:...` |

```json
{ "intent": "add_public_key", "public_key": "ed25519:5TagutioHgKLh7KZ1VEFBYfgRkPtqnKm9LoMnJMJugxm" }
```

Signed:

```json
[
  {
    "standard": "nep413",
    "payload": {
      "recipient": "intents.near",
      "nonce": "Vij2xgAlKBKzwKyKBC58QRjK3paApkNO6LU77m306Vw=",
      "message": "{\"deadline\":\"2025-05-21T08:04:27.483198Z\",\"intents\":[{\"intent\":\"add_public_key\",\"public_key\":\"ed25519:5TagutioHgKLh7KZ1VEFBYfgRkPtqnKm9LoMnJMJugxm\"}],\"signer_id\":\"alice.near\"}"
    },
    "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
    "signature": "ed25519:M6gK8WMNBL9vnkuScshNuKF5Yro5gQNRLpTTbruadR54AQvi53xWw8NizyCRbdM3j6y9XZ7MJy4DtQ1JLDz4xGQ"
  }
]
```

Event: `public_key_added`.

### remove_public_key

| Field        | Description   |
| ------------ | ------------- |
| `public_key` | Key to remove |

```json
{
  "intent": "remove_public_key",
  "public_key": "ed25519:5TagutioHgKLh7KZ1VEFBYfgRkPtqnKm9LoMnJMJugxm"
}
```

Signed:

```json
[
  {
    "standard": "nep413",
    "payload": {
      "recipient": "intents.near",
      "nonce": "Vij2xgAlKBKzAAxeFUp9QRi4FmMX9Jj6kmrjkUTtltk=",
      "message": "{\"deadline\":\"2025-05-21T08:24:47.536976Z\",\"intents\":[{\"intent\":\"remove_public_key\",\"public_key\":\"ed25519:5TagutioHgKLh7KZ1VEFBYfgRkPtqnKm9LoMnJMJugxm\"}],\"signer_id\":\"alice.near\"}"
    },
    "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
    "signature": "ed25519:3E11skwith3ub3w22FnUdcqYzDFy698qBnP8FEPjZyZKbFtqUZK17AXGSLiwnHXppGrV8wbbGafX8fqXUvefoE8p"
  }
]
```

Event: `public_key_removed`.

### transfer

Moves tokens from the signer to another account inside the Verifier. Also possible by direct `mt_transfer` call (https://near.github.io/intents/defuse_nep245/trait.MultiTokenCore.html#tymethod.mt_transfer).

| Field         | Description                                                             |
| ------------- | ----------------------------------------------------------------------- |
| `receiver_id` | Receiving account                                                       |
| `tokens`      | Map of prefixed token ID -> amount string (`balances-and-token-ids.md`) |
| `memo`        | Optional                                                                |

```json
{ "intent": "transfer", "receiver_id": "bob.near", "tokens": { "nep141:usdc.near": "10" } }
```

Signed:

```json
[
  {
    "standard": "nep413",
    "payload": {
      "recipient": "intents.near",
      "nonce": "Vij2xgAlKBKzgNPJFViEQRhm1GXQz/Vt+TS0PazCsJQ=",
      "message": "{\"deadline\":\"2025-05-21T10:34:04.254392Z\",\"intents\":[{\"intent\":\"transfer\",\"receiver_id\":\"bob.near\",\"tokens\":{\"nep141:usdc.near\":\"10\"}}],\"signer_id\":\"alice.near\"}"
    },
    "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
    "signature": "ed25519:4nY7kjYV11djwsZ9UmezX1eoVMnzTg2wN6jT67o5vyWnibQ7g34zti8wc9imafbAzH5v4rqmksiextQCas14uxm5"
  }
]
```

Event: `transfer`.

### ft_withdraw, nft_withdraw, mt_withdraw, native_withdraw

Move tokens out of the Verifier to an arbitrary address: `FtWithdraw` (fungible), `NftWithdraw` (NFT), `MtWithdraw` (multi token), `NativeWithdraw` (native NEAR). The docs document fields only for the fungible case:

| Field             | Description                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| `token`           | Token contract, no prefix (e.g. `usdc.near`)                                                      |
| `receiver_id`     | NEAR account receiving the tokens                                                                 |
| `amount`          | Smallest unit                                                                                     |
| `memo`            | Optional                                                                                          |
| `msg`             | Optional; passed to `ft_transfer_call`. If omitted, `ft_transfer` is used (refundable on failure) |
| `storage_deposit` | Optional wNEAR amount for the receiver's storage on the token contract. Not refunded on failure   |

```json
{ "intent": "ft_withdraw", "token": "usdc.near", "receiver_id": "bob.near", "amount": "1000" }
```

Signed:

```json
[
  {
    "standard": "nep413",
    "payload": {
      "recipient": "intents.near",
      "nonce": "Vij2xgAlKBKzgNPJFViEQRiRYtwetaXk8zFqV//Lq3c=",
      "message": "{\"deadline\":\"2025-05-21T10:45:30.098925Z\",\"intents\":[{\"intent\":\"ft_withdraw\",\"token\":\"usdc.near\",\"receiver_id\":\"bob.near\",\"amount\":\"1000\"}],\"signer_id\":\"alice.near\"}"
    },
    "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
    "signature": "ed25519:XYNGWVRyGFGRVZAAn62k9r8qthzbj4a5Ct9eCjrSUW9hXpPRaBvqpLKXpaeBgsekfLFiTLdXMEitrbsZAmMmdmU"
  }
]
```

On success the tokens are in `usdc.near` under `bob.near`. For the other variants' fields, see the Rust structs linked in `withdrawals.md`. Events: `ft_withdraw`, `nft_withdraw`, `mt_withdraw`, `native_withdraw`.

### storage_deposit

NEP-145 `storage_deposit` call for `account_id` on `contract_id`. `amount` is taken from the signer's NEP-141 wNEAR (`nep141:wrap.near`) balance and is not refunded.

| Field         | Description                                       |
| ------------- | ------------------------------------------------- |
| `contract_id` | Contract to deposit storage on (e.g. `usdc.near`) |
| `account_id`  | Account to deposit storage for                    |
| `amount`      | wNEAR amount in yoctoNEAR                         |

```json
{
  "intent": "storage_deposit",
  "contract_id": "usdc.near",
  "account_id": "bob.near",
  "amount": "1250000000000000000000"
}
```

Signed:

```json
[
  {
    "standard": "nep413",
    "payload": {
      "recipient": "intents.near",
      "nonce": "Vij2xgAlKBKzgNPJFViEQRhA/qs878LtXEL9iIjJC14=",
      "message": "{\"deadline\":\"2025-05-21T11:06:28.803408Z\",\"intents\":[{\"intent\":\"storage_deposit\",\"contract_id\":\"usdc.near\",\"account_id\":\"bob.near\",\"amount\":\"1250000000000000000000\"}],\"signer_id\":\"alice.near\"}"
    },
    "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
    "signature": "ed25519:4rAYXBa9UY6Zw32dKcGrXgydParzzdygEwdAaaKRg9TxXSP9541rikLWhVCtJqFHJh4Rcvpp2YrbRQ4LBaay7Xa6"
  }
]
```

Event: `storage_deposit`.

### token_diff

Declares willingness to have a set of balance changes applied. 100 A for 200 B is `{"A": "-100", "B": "200"}`. The Verifier resolves matching diffs into transfers between parties. Diffs across one batch must sum to zero per token, or the whole batch fails.

| Field      | Description                                                                             |
| ---------- | --------------------------------------------------------------------------------------- |
| `diff`     | Map of prefixed token ID -> signed amount string. Negative = given, positive = received |
| `memo`     | Optional                                                                                |
| `referral` | Optional account ID for referral tracking                                               |

Alice gives 10 USDC for 10 USDT; Bob does the opposite. Matched through the Message Bus (`near-intents-market-makers`) or any off-chain channel, then submitted together.

```json
{ "intent": "token_diff", "diff": { "nep141:usdc.near": "-10", "nep141:usdt.near": "10" } }
```

```json
{ "intent": "token_diff", "diff": { "nep141:usdc.near": "10", "nep141:usdt.near": "-10" } }
```

Signed batch:

```json
[
  {
    "standard": "nep413",
    "payload": {
      "recipient": "intents.near",
      "nonce": "Vij2xgAlKBKzgMh0PGuHQRiOD4cMhPLCgZfb8bCmR7s=",
      "message": "{\"deadline\":\"2025-05-21T11:30:25.042157Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:usdc.near\":\"-10\",\"nep141:usdt.near\":\"10\"}}],\"signer_id\":\"alice.near\"}"
    },
    "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
    "signature": "ed25519:2tKuCpxqtx6YUY6LRkQGeqmAizA8CKhkFtYdsHsAGRjwm4tFcPHHhBRGtuQAAbAkUkwJ6n2UptTP4Mpot1cTvf2u"
  },
  {
    "standard": "nep413",
    "payload": {
      "recipient": "intents.near",
      "nonce": "Vij2xgAlKBKzgMh0PGuHQRhE5M+mHoAocV57AzeIPuQ=",
      "message": "{\"deadline\":\"2025-05-21T11:30:25.054132Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:usdc.near\":\"10\",\"nep141:usdt.near\":\"-10\"}}],\"signer_id\":\"bob.near\"}"
    },
    "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
    "signature": "ed25519:gTrJn3CaESvDJ765SDZ7JdkXupeGApjU6t66XpwrCXKM5K7b4VEeZXxL6NSL7i5zJ2Dn1aracg9xubktcPLwHEq"
  }
]
```

Event: `token_diff`, then `intents_executed`. Fees on trades are visible via `simulate_intents` (`state.fee`, pips).

## Submitting

Pass the array above as `signed` to `execute_intents` on `intents.near` (or embed it in a deposit `msg` via `DepositMessage.execute_intents`, see `deposits.md`). Bundling can be done by the Message Bus, a third party, or any off-chain channel. The docs do not specify gas or attached deposit for `execute_intents`. Validate first with `simulate_intents` (`simulating-intents.md`).
