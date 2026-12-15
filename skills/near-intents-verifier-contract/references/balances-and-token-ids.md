# Balances and Token IDs

Source: https://docs.near-intents.org/integration/verifier-contract/deposits-and-withdrawals/balances.md, https://docs.near-intents.org/integration/verifier-contract/deposits-and-withdrawals/withdrawals.md

After deposit, the Verifier stores every token as a NEP-245 multi token (https://nomicon.io/Standards/Tokens/MultiToken/Core), so all standards are handled uniformly.

## Token ID format

| Token type             | Prefix    | Example                          |
| ---------------------- | --------- | -------------------------------- |
| Fungible (NEP-141)     | `nep141:` | `nep141:wrap.near`               |
| Non-fungible (NEP-171) | `nep171:` | `nep171:coolnfts.near:rock.near` |
| Multi Token (NEP-245)  | `nep245:` | `nep245:mygame.near:shield.near` |

NEP-171 and NEP-245 IDs are `<prefix><contract>:<token id on that contract>`.

### Where prefixes apply

| Context                                                       | Format     | Example            |
| ------------------------------------------------------------- | ---------- | ------------------ |
| `transfer` intent `tokens` keys                               | Prefixed   | `nep141:usdc.near` |
| `token_diff` intent `diff` keys                               | Prefixed   | `nep141:usdt.near` |
| `mt_balance_of` / `mt_batch_balance_of` `token_id(s)`         | Prefixed   | `nep141:wrap.near` |
| Direct `ft_withdraw` call `token`                             | Unprefixed | `wrap.near`        |
| `ft_withdraw` / `nft_withdraw` / `mt_withdraw` intent `token` | Unprefixed | `usdc.near`        |

The withdrawals page contains a note saying signed intents use prefixed IDs, but the same page and the intent-types page state that withdraw intents use unprefixed IDs and all examples are unprefixed. Follow the examples.

## Single balance: `mt_balance_of`

| Arg          | Description       |
| ------------ | ----------------- |
| `account_id` | Account to query  |
| `token_id`   | Prefixed token ID |

NEAR CLI:

```bash
near contract call-function as-read-only intents.near mt_balance_of \
  json-args '{"account_id": "your-account.near", "token_id": "nep141:wrap.near"}' \
  network-config mainnet now
```

near-api-js:

```typescript
import { JsonRpcProvider } from "near-api-js";

const provider = new JsonRpcProvider({ url: "https://rpc.fastnear.com" });

const balance = await provider.callFunction({
  contractId: "intents.near",
  method: "mt_balance_of",
  args: {
    account_id: "your-account.near",
    token_id: "nep141:wrap.near",
  },
});
```

## Batch: `mt_batch_balance_of`

| Arg          | Description                 |
| ------------ | --------------------------- |
| `account_id` | Account to query            |
| `token_ids`  | Array of prefixed token IDs |

NEAR CLI:

```bash
near contract call-function as-read-only intents.near mt_batch_balance_of \
  json-args '{"account_id": "your-account.near", "token_ids": ["nep141:wrap.near", "nep141:usdt.tether-token.near"]}' \
  network-config mainnet now
```

near-api-js:

```typescript
const balances = await provider.callFunction({
  contractId: "intents.near",
  method: "mt_batch_balance_of",
  args: {
    account_id: "your-account.near",
    token_ids: ["nep141:wrap.near", "nep141:usdt.tether-token.near"],
  },
});
```

Response (array of strings, same order as `token_ids`):

```json
["3000004000004000006", "10"]
```

Balances are in each token's smallest unit (yoctoNEAR for wNEAR).

## Transfers by direct call

Balances can also be moved between Verifier accounts with the NEP-245 `mt_transfer` method (https://near.github.io/intents/defuse_nep245/trait.MultiTokenCore.html#tymethod.mt_transfer) instead of a `transfer` intent. The docs give no argument example.
