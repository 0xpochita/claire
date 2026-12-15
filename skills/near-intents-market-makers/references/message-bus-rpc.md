# Message Bus JSON-RPC

Source: https://docs.near-intents.org/integration/market-makers/message-bus/rpc.md, https://docs.near-intents.org/integration/market-makers/message-bus/introduction.md

Request quotes, publish signed intents, and check intent status on the Message Bus over HTTP JSON-RPC. Solvers receive and answer quote requests over the WebSocket instead (`message-bus-websocket.md`). Integrators that only want swaps should use the 1Click API (`near-intents-1click-api` skill).

| Item        | Value                                                                        |
| ----------- | ---------------------------------------------------------------------------- |
| Endpoint    | `POST https://solver-relay-v2.chaindefuser.com/rpc`                          |
| Auth header | `X-API-Key: <your_jwt_token>` (from https://partners.near-intents.org)       |
| Envelope    | `{ "id": <n>, "jsonrpc": "2.0", "method": "<name>", "params": [ { ... } ] }` |

## quote

Forwards the request to all solvers, waits up to 3000ms, returns all available options. Provide exactly one of `exact_amount_in` / `exact_amount_out`.

| Param                         | Type   | Required | Notes                                                                        |
| ----------------------------- | ------ | -------- | ---------------------------------------------------------------------------- |
| `defuse_asset_identifier_in`  | string | yes      | e.g. `nep141:ft1.near`                                                       |
| `defuse_asset_identifier_out` | string | yes      | e.g. `nep141:ft2.near`                                                       |
| `exact_amount_in`             | string | one of   | Input amount                                                                 |
| `exact_amount_out`            | string | one of   | Output amount                                                                |
| `min_deadline_ms`             | number | no       | Default `60000`. Minimum validity of offers; shorter may yield better prices |

```json
{
  "id": 1,
  "jsonrpc": "2.0",
  "method": "quote",
  "params": [
    {
      "defuse_asset_identifier_in": "nep141:ft1.near",
      "defuse_asset_identifier_out": "nep141:ft2.near",
      "exact_amount_in": "1000",
      "min_deadline_ms": 60000
    }
  ]
}
```

Response `result` is an array:

| Field                                 | Meaning                                        |
| ------------------------------------- | ---------------------------------------------- |
| `quote_hash`                          | Quote response hash (pass to `publish_intent`) |
| `defuse_asset_identifier_in` / `_out` | Pair                                           |
| `amount_in`                           | Exact if specified, proposed otherwise         |
| `amount_out`                          | Exact if specified, proposed otherwise         |
| `expiration_time`                     | Offer expiry, e.g. `2024-10-01T12:10:27Z`      |

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": [
    {
      "quote_hash": "00000000000000000000000000000000",
      "defuse_asset_identifier_in": "nep141:ft1.near",
      "defuse_asset_identifier_out": "nep141:ft2.near",
      "amount_in": "1000",
      "amount_out": "2000",
      "expiration_time": "2024-10-01T12:10:27Z"
    }
  ]
}
```

## publish_intent

Submit a signed user intent for execution against one or more quotes. Supported standards: `nep413`, `erc191`, `raw_ed25519`. `public_key`/`signature` come from signing with a key registered on the Verifier via `add_public_key`. Full per-standard spec: `near-intents-verifier-contract` skill (signing).

| Param          | Type     | Required | Notes                               |
| -------------- | -------- | -------- | ----------------------------------- |
| `quote_hashes` | string[] | yes      | Quote hashes from solvers           |
| `signed_data`  | object   | yes      | Shape depends on `standard` (below) |

`signed_data` by standard:

| Standard      | Fields                                                                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nep413`      | `standard`, `payload.message` (stringified intent payload), `payload.nonce`, `payload.recipient` (`"intents.near"`), `payload.callbackUrl` (optional, some wallets), `signature`, `public_key` |
| `erc191`      | `standard`, `payload` (stringified intent payload), `signature`                                                                                                                                |
| `raw_ed25519` | `standard`, `payload` (stringified intent payload), `signature`, `public_key`                                                                                                                  |

```json
{
  "id": 1,
  "jsonrpc": "2.0",
  "method": "publish_intent",
  "params": [
    {
      "quote_hashes": ["00000000000000000000000000000000"],
      "signed_data": {
        "standard": "nep413",
        "payload": {
          "recipient": "intents.near",
          "nonce": "Vij2xgAlKBKzAEiS6N1S/hfrNi8/We0ieTmcMBti1YE=",
          "message": "{\"deadline\":\"2024-10-14T12:53:40.000Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:ft1.near\":\"300\",\"nep141:ft2.near\":\"-500\"}}],\"signer_id\":\"user.near\"}"
        },
        "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
        "signature": "ed25519:5tk3UyFcAgnd6D4ZAuzEdZqMrneRSiTqe48ptjbjYHwiCy2vTw38uDB3KusW2cEsF3TGcqZXoQmRaeNs2erhPpqu"
      }
    }
  ]
}
```

ERC-191 variant of `signed_data`:

```json
{
  "standard": "erc191",
  "payload": "{\"deadline\":\"2024-10-14T12:53:40.000Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:ft1.near\":\"300\",\"nep141:ft2.near\":\"-500\"}}],\"signer_id\":\"0x1dda60d784483fbb54304c68830d42a706327c6d\"}",
  "signature": "0x8a1b7e...c1b"
}
```

Raw Ed25519 variant of `signed_data`:

```json
{
  "standard": "raw_ed25519",
  "payload": "{\"deadline\":\"2024-10-14T12:53:40.000Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:ft1.near\":\"300\",\"nep141:ft2.near\":\"-500\"}}],\"signer_id\":\"user.near\"}",
  "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
  "signature": "ed25519:5tk3UyFcAgnd6D4ZAuzEdZqMrneRSiTqe48ptjbjYHwiCy2vTw38uDB3KusW2cEsF3TGcqZXoQmRaeNs2erhPpqu"
}
```

Response:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": { "status": "OK", "intent_hash": "00000000000000000000000000000000" }
}
```

| Field         | Meaning                                   |
| ------------- | ----------------------------------------- |
| `status`      | `"OK"` or `"FAILED"`                      |
| `reason`      | Error reason when failed                  |
| `intent_hash` | Intent identifier (use with `get_status`) |

## publish_intents

Submit several signed intents in one call. Failed ones are requoted and retried by default instead of failing the batch.

| Param          | Type     | Required | Notes                                                                                          |
| -------------- | -------- | -------- | ---------------------------------------------------------------------------------------------- |
| `quote_hashes` | string[] | yes      | Quote hashes, one set per intent                                                               |
| `signed_datas` | object[] | yes      | Same shape as `signed_data` above                                                              |
| `requote`      | boolean  | no       | Default `true` (also when omitted): requote and retry failures. `false` reports failures as-is |

```json
{
  "id": 1,
  "jsonrpc": "2.0",
  "method": "publish_intents",
  "params": [
    {
      "quote_hashes": ["00000000000000000000000000000000"],
      "signed_datas": [
        {
          "standard": "nep413",
          "payload": {
            "recipient": "intents.near",
            "nonce": "Vij2xgAlKBKzAEiS6N1S/hfrNi8/We0ieTmcMBti1YE=",
            "message": "{\"deadline\":\"2024-10-14T12:53:40.000Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:ft1.near\":\"300\",\"nep141:ft2.near\":\"-500\"}}],\"signer_id\":\"user.near\"}"
          },
          "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
          "signature": "ed25519:5tk3UyFcAgnd6D4ZAuzEdZqMrneRSiTqe48ptjbjYHwiCy2vTw38uDB3KusW2cEsF3TGcqZXoQmRaeNs2erhPpqu"
        }
      ],
      "requote": true
    }
  ]
}
```

Response fields are the same as `publish_intent` (the documented example returns a single `{ status, intent_hash }` object; per-intent result shape for multi-intent batches is not documented).

## get_status

| Param         | Type   | Required |
| ------------- | ------ | -------- |
| `intent_hash` | string | yes      |

```json
{
  "id": 1,
  "jsonrpc": "2.0",
  "method": "get_status",
  "params": [{ "intent_hash": "00000000000000000000000000000000" }]
}
```

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "intent_hash": "00000000000000000000000000000000",
    "status": "SETTLED",
    "status_details": "Settled in block 123456789",
    "data": { "hash": "8yFNEk7GmRcM3NMJihwCKXt8ZANLpL2koVFWWH1MEEj" },
    "filled_amounts": ["300"]
  }
}
```

| Field            | Meaning                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| `intent_hash`    | Intent identifier                                                                                  |
| `status`         | See table below                                                                                    |
| `status_details` | Human-readable detail, e.g. failure reason for `NOT_FOUND_OR_NOT_VALID`                            |
| `data.hash`      | NEAR transaction hash, if available                                                                |
| `filled_amounts` | Amounts filled per leg, in the order of the intent's diffs (useful for partial `token_diff` fills) |

| Status                   | Meaning                                   |
| ------------------------ | ----------------------------------------- |
| `PENDING`                | Received, awaiting execution              |
| `TX_BROADCASTED`         | Transaction sent to the Verifier          |
| `SETTLED`                | Settled on-chain                          |
| `NOT_FOUND_OR_NOT_VALID` | Not received, expired, or execution error |

`get_status` is a live lookup: once an intent expires or is evicted it returns `NOT_FOUND_OR_NOT_VALID`. There is no "list my fills" endpoint; persist your own ledger.

## acknowledge over HTTP

`acknowledge` is also reachable over HTTP JSON-RPC; using it on a non-guaranteed stream returns `acknowledge is only supported on the quote_status and shield_status streams`. See `guaranteed-delivery.md`.
