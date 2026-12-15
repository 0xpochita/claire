# Events

Source: https://docs.near-intents.org/integration/verifier-contract/events.md, https://docs.near-intents.org/integration/verifier-contract/simulating-intents.md

The Verifier emits NEP-297 events (https://github.com/near/NEPs/blob/master/neps/nep-0297.md) for every intent execution and balance change. Use them to track on-chain actions, build indexers, and verify outcomes. `simulate_intents` returns the same events in `logs` before execution.

## Format

Each event is a receipt log line prefixed with `EVENT_JSON:`, followed by a DIP-4 JSON object:

| Field      | Description                        |
| ---------- | ---------------------------------- |
| `standard` | Always `"dip4"`                    |
| `version`  | DIP-4 version, currently `"0.3.0"` |
| `event`    | Event name                         |
| `data`     | Array of event-specific payloads   |

```json
EVENT_JSON:{
  "standard": "dip4",
  "version": "0.3.0",
  "event": "token_diff",
  "data": [
    {
      "account_id": "charlie.near",
      "intent_hash": "5GpL6PsUQVHFYAk5FWEwBUaEQqcZkc2SjTvPYHgHAnx8",
      "diff": {
        "nep141:usdc.near": "-100",
        "nep141:usdt.near": "100"
      }
    }
  ]
}
```

Parsing in TypeScript:

```typescript
const events = logs
  .filter((l) => l.startsWith("EVENT_JSON:"))
  .map((l) => JSON.parse(l.slice("EVENT_JSON:".length)));
```

## Intent events

Full list: https://near.github.io/intents/defuse_core/events/enum.DefuseEvent.html

| Event                | Emitted when                                    |
| -------------------- | ----------------------------------------------- |
| `public_key_added`   | A public key is added to an account             |
| `public_key_removed` | A public key is removed from an account         |
| `transfer`           | A transfer between two accounts executes        |
| `token_diff`         | A `token_diff` intent executes successfully     |
| `intents_executed`   | After successfully executing the listed intents |
| `ft_withdraw`        | A fungible token withdrawal intent is made      |
| `nft_withdraw`       | An NFT withdrawal intent is made                |
| `mt_withdraw`        | A multi-token withdrawal intent is made         |
| `native_withdraw`    | A native NEAR withdrawal intent is made         |
| `storage_deposit`    | A storage deposit intent is submitted           |

Withdrawal events are hard to emit only on success because the outcome depends on cross-contract calls. Treat them as "requested", and confirm delivery on the token contract.

### Documented `data` shapes

| Event              | `data[]` item fields (from docs examples)                                       |
| ------------------ | ------------------------------------------------------------------------------- |
| `token_diff`       | `account_id`, `intent_hash`, `diff` (prefixed token ID -> signed amount string) |
| `intents_executed` | `account_id`, `intent_hash`, `nonce` (base64)                                   |

```json
{
  "data": [
    {
      "account_id": "charlie.near",
      "intent_hash": "5GpL6PsUQVHFYAk5FWEwBUaEQqcZkc2SjTvPYHgHAnx8",
      "nonce": "Vij2xgAlKBKzwJcGrQQYQhiLk1HU5AVNH1M3PhtxosE="
    },
    {
      "account_id": "drake.near",
      "intent_hash": "4ejradLAAPBhBVAn6tBYExpuj2VCn5f5VEBfVajNXiXk",
      "nonce": "Vij2xgAlKBKzwJcGrQQYQhjtxxGCsZQhM2DP7btPexE="
    }
  ],
  "event": "intents_executed",
  "standard": "dip4",
  "version": "0.3.0"
}
```

Data shapes of the other intent events are not shown in the docs; see the Rust `DefuseEvent` enum.

## Multi Token (NEP-245) events

Internal balance changes. Enum: https://near.github.io/intents/defuse_nep245/enum.MtEvent.html

| Event         | Emitted when                                           | Struct                                                                   |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| `mt_mint`     | An account's balance increases (deposits)              | https://near.github.io/intents/defuse_nep245/struct.MtMintEvent.html     |
| `mt_burn`     | An account's balance decreases (withdrawals)           | https://near.github.io/intents/defuse_nep245/struct.MtBurnEvent.html     |
| `mt_transfer` | Tokens move between accounts (e.g. after `token_diff`) | https://near.github.io/intents/defuse_nep245/struct.MtTransferEvent.html |

"Mint" and "burn" are from the Verifier's view: it holds isolated per-account balances stored as NEP-245 multi tokens, so an increase is a mint and a decrease is a burn, even though tokens are conserved overall.

The docs do not show the envelope (`standard`/`version`) for `mt_*` events.
