# Simulating Intents

Source: https://docs.near-intents.org/integration/verifier-contract/simulating-intents.md, https://docs.near-intents.org/integration/verifier-contract/intent-types-and-execution.md

`simulate_intents` (https://near.github.io/intents/defuse/intents/trait.Intents.html#tymethod.simulate_intents) runs intent code without modifying Verifier state. It takes the same `MultiPayload` input as `execute_intents`.

Use it to:

- validate signature format before executing,
- check a withdrawal will work,
- see the fee the Verifier will charge on a trade,
- read the current nonce salt.

## Request

```json
{
  "signed": [
    {
      "standard": "nep413",
      "payload": {
        "recipient": "intents.near",
        "nonce": "Vij2xgAlKBKzwJcGrQQYQhiLk1HU5AVNH1M3PhtxosE=",
        "message": "{\"deadline\":\"2025-05-23T07:40:13.735337Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:usdc.near\":\"-100\",\"nep141:usdt.near\":\"100\"}}],\"signer_id\":\"charlie.near\"}"
      },
      "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
      "signature": "ed25519:617X6QMiwFohRHqEuFwZ8aGU6Gn8PsH1DM3grArCYSKSvLz4wBPPGLzLPX3SLstLB331ESGPUToaPkUE7DvgefUu"
    },
    {
      "standard": "nep413",
      "payload": {
        "recipient": "intents.near",
        "nonce": "Vij2xgAlKBKzwJcGrQQYQhjtxxGCsZQhM2DP7btPexE=",
        "message": "{\"deadline\":\"2025-05-23T07:40:13.753085Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:usdc.near\":\"100\",\"nep141:usdt.near\":\"-100\"}}],\"signer_id\":\"drake.near\"}"
      },
      "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
      "signature": "ed25519:3mLCEKyhofYLVakC9qgyb2FWh4L3jQxnUNyBHxYMTC13bo9y4AeqRh29dDYC4ZAQk4Z4mA2QZL8y7KGGKp5Pc3S1"
    }
  ]
}
```

Calling it with near-api-js as a view call (the docs do not show the call itself; a view call is inferred from it not modifying state):

```typescript
import { JsonRpcProvider } from "near-api-js";

const provider = new JsonRpcProvider({ url: "https://rpc.fastnear.com" });

const result = await provider.callFunction({
  contractId: "intents.near",
  method: "simulate_intents",
  args: { signed },
});
```

## Response

```json
{
  "intents_executed": [
    {
      "intent_hash": "5GpL6PsUQVHFYAk5FWEwBUaEQqcZkc2SjTvPYHgHAnx8",
      "account_id": "charlie.near",
      "nonce": "Vij2xgAlKBKzwJcGrQQYQhiLk1HU5AVNH1M3PhtxosE="
    },
    {
      "intent_hash": "4ejradLAAPBhBVAn6tBYExpuj2VCn5f5VEBfVajNXiXk",
      "account_id": "drake.near",
      "nonce": "Vij2xgAlKBKzwJcGrQQYQhjtxxGCsZQhM2DP7btPexE="
    }
  ],
  "logs": [
    "EVENT_JSON:{\"data\":[{\"account_id\":\"charlie.near\",\"diff\":{\"nep141:usdc.near\":\"-100\",\"nep141:usdt.near\":\"100\"},\"intent_hash\":\"5GpL6PsUQVHFYAk5FWEwBUaEQqcZkc2SjTvPYHgHAnx8\"}],\"event\":\"token_diff\",\"standard\":\"dip4\",\"version\":\"0.3.0\"}",
    "EVENT_JSON:{\"data\":[{\"account_id\":\"drake.near\",\"diff\":{\"nep141:usdc.near\":\"100\",\"nep141:usdt.near\":\"-100\"},\"intent_hash\":\"4ejradLAAPBhBVAn6tBYExpuj2VCn5f5VEBfVajNXiXk\"}],\"event\":\"token_diff\",\"standard\":\"dip4\",\"version\":\"0.3.0\"}",
    "EVENT_JSON:{\"data\":[{\"account_id\":\"charlie.near\",\"intent_hash\":\"5GpL6PsUQVHFYAk5FWEwBUaEQqcZkc2SjTvPYHgHAnx8\",\"nonce\":\"Vij2xgAlKBKzwJcGrQQYQhiLk1HU5AVNH1M3PhtxosE=\"},{\"account_id\":\"drake.near\",\"intent_hash\":\"4ejradLAAPBhBVAn6tBYExpuj2VCn5f5VEBfVajNXiXk\",\"nonce\":\"Vij2xgAlKBKzwJcGrQQYQhjtxxGCsZQhM2DP7btPexE=\"}],\"event\":\"intents_executed\",\"standard\":\"dip4\",\"version\":\"0.3.0\"}"
  ],
  "min_deadline": "2025-05-23T07:40:13.735337Z",
  "state": {
    "fee": 100,
    "current_salt": "252812b3"
  }
}
```

| Field                            | Description                                                      |
| -------------------------------- | ---------------------------------------------------------------- |
| `intents_executed`               | Intent events collected during simulation                        |
| `intents_executed[].intent_hash` | Unique intent hash                                               |
| `intents_executed[].account_id`  | Account that signed the intent                                   |
| `intents_executed[].nonce`       | Base64 nonce used                                                |
| `logs`                           | DIP-4 event JSON strings that execution would emit (`events.md`) |
| `min_deadline`                   | Earliest deadline among all intents in the batch                 |
| `state.fee`                      | Current fee in pips (100 pips = 0.01%)                           |
| `state.current_salt`             | Current 4-byte salt, hex                                         |

Use `state.current_salt` when building nonces. A nonce is valid only if its embedded salt matches a salt in the contract's registry (https://github.com/near/intents/tree/main/defuse#nonces). The salt is also available from the `current_salt` view method (`intent-types.md`).

The output may gain fields in future updates. The docs do not describe the error format for a failing simulation.

## Accuracy

- Designed to closely match real execution; to date, simulation and execution have always matched. Report any mismatch to the NEAR Intents team as a bug.
- Exact simulation is impossible because NEAR is asynchronous.
- Only side effects inside the Verifier are reflected. Effects of external async calls (e.g. the token contract receiving a withdrawal, storage deposits on other contracts) are excluded.
