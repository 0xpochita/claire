# Withdrawals

Source: https://docs.near-intents.org/integration/verifier-contract/deposits-and-withdrawals/withdrawals.md, https://docs.near-intents.org/integration/verifier-contract/intent-types-and-execution.md

Deposited tokens stay owned by your Verifier account and can be withdrawn at any time. Two methods:

1. **Direct function call** on `intents.near` (from the owning NEAR account).
2. **Signed intent** submitted via `execute_intents` (any signer type, including implicit accounts). The signer's public key must be registered (named accounts: `add_public_key`; implicit accounts: automatic).

Both use the unprefixed token contract in `token` (e.g. `usdc.near`). Prefixes (`nep141:`) appear only in `transfer` and `token_diff` intents. The page also contains a note claiming signed intents use prefixed IDs; this contradicts its own example and the intent-types page.

## Functions by token type

| Token type          | Direct function | Intent (`intent` value)              |
| ------------------- | --------------- | ------------------------------------ |
| NEP-141 fungible    | `ft_withdraw`   | `FtWithdraw` (`ft_withdraw`)         |
| NEP-171 NFT         | `nft_withdraw`  | `NftWithdraw` (`nft_withdraw`)       |
| NEP-245 multi token | `mt_withdraw`   | `MtWithdraw` (`mt_withdraw`)         |
| Native NEAR         | N/A             | `NativeWithdraw` (`native_withdraw`) |

Rust references:

- `ft_withdraw`: https://near.github.io/intents/defuse/tokens/nep141/trait.FungibleTokenWithdrawer.html#tymethod.ft_withdraw
- `nft_withdraw`: https://near.github.io/intents/defuse/tokens/nep171/trait.NonFungibleTokenWithdrawer.html#tymethod.nft_withdraw
- `mt_withdraw`: https://near.github.io/intents/defuse/tokens/nep245/trait.MultiTokenWithdrawer.html#tymethod.mt_withdraw
- `FtWithdraw`: https://near.github.io/intents/defuse_core/intents/tokens/struct.FtWithdraw.html
- `NftWithdraw`: https://near.github.io/intents/defuse_core/intents/tokens/struct.NftWithdraw.html
- `MtWithdraw`: https://near.github.io/intents/defuse_core/intents/tokens/struct.MtWithdraw.html
- `NativeWithdraw`: https://near.github.io/intents/defuse_core/intents/tokens/struct.NativeWithdraw.html

The docs only give field-level detail and examples for the fungible variant. For `nft_withdraw`, `mt_withdraw` and `native_withdraw` argument names, use the Rust docs above; NFT withdrawals "follow the same patterns".

## `ft_withdraw` direct call

NEAR CLI:

```bash
near call intents.near ft_withdraw \
  '{"token": "<token-contract>", "receiver_id": "your-account.near", "amount": "<amount>"}' \
  --deposit 0.000000000000000000000001 \
  --gas 100000000000000 \
  --useAccount your-account.near \
  --networkId mainnet
```

near-api-js:

```typescript
import { Account, JsonRpcProvider, teraToGas, KeyPairString } from "near-api-js";

const accountId = "your-account.near";
const privateKey = "ed25519:3D4YudU..." as KeyPairString;

const provider = new JsonRpcProvider({ url: "https://rpc.fastnear.com" });
const account = new Account(accountId, provider, privateKey);

await account.callFunction({
  contractId: "intents.near",
  methodName: "ft_withdraw",
  args: {
    token: "<token-contract>",
    receiver_id: "your-account.near",
    amount: "<amount>",
  },
  gas: teraToGas("100"),
  deposit: 1n,
});
```

| Parameter     | Description                                                               |
| ------------- | ------------------------------------------------------------------------- |
| `token`       | Token contract, no prefix (e.g. `wrap.near`)                              |
| `receiver_id` | NEAR account receiving the tokens                                         |
| `amount`      | Smallest unit (wNEAR 24 decimals, USDC 6)                                 |
| `msg`         | Optional. Omit or `null` for `ft_transfer` with refund protection (below) |
| deposit       | `1` yoctoNEAR                                                             |
| gas           | `100` Tgas to cover the cross-contract call                               |

## `ft_withdraw` intent

| Field             | Description                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `token`           | Token contract, no prefix                                                                            |
| `receiver_id`     | NEAR account receiving the tokens                                                                    |
| `amount`          | Smallest unit                                                                                        |
| `memo`            | Optional memo                                                                                        |
| `msg`             | Optional. If set, `ft_transfer_call` is used instead of `ft_transfer` (no refund)                    |
| `storage_deposit` | Optional wNEAR amount paid for the receiver's storage on the token contract. Not refunded on failure |

```json
{
  "intent": "ft_withdraw",
  "token": "usdc.near",
  "receiver_id": "bob.near",
  "amount": "1000"
}
```

On success the tokens sit in the `usdc.near` contract under `bob.near`; they have left the Verifier.

Signed example:

```json
{
  "standard": "nep413",
  "payload": {
    "recipient": "intents.near",
    "nonce": "Vij2xgAlKBKzgNPJFViEQRhPvveC+P9xRwOXFW/IK5w=",
    "message": "{\"deadline\":\"2025-05-20T13:29:34.360380Z\",\"intents\":[{\"intent\":\"ft_withdraw\",\"token\":\"wrap.near\",\"receiver_id\":\"alice.near\",\"amount\":\"1000\"}],\"signer_id\":\"user1.test.near\"}"
  },
  "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
  "signature": "ed25519:5op5APf9YaRznvMVwZBw6GGk9ychU3QtNRKJSxuVajHFMQths4ZZMRoAENU1zWhjinqz8KuLNyM9589c86opopyT"
}
```

Submit it inside `execute_intents({ signed: [ ... ] })` (`intent-types.md`). Withdrawals can be combined with swaps in one payload, e.g. `token_diff` followed by `ft_withdraw` (see the `erc191` example in `signing-intents.md`).

## Refunds on failed withdrawals

Applies to all withdrawal types except `NativeWithdraw` (native NEAR transfers cannot fail).

A refund restores the Verifier balance when the withdrawal fails on the target token contract. It depends on `msg`:

| `msg` value                | Transfer method    | Refund on failure |
| -------------------------- | ------------------ | ----------------- |
| Not specified or `null`    | `ft_transfer`      | Yes               |
| Any string, including `""` | `ft_transfer_call` | No                |

The same applies to NFT and multi token withdrawals with `nft_transfer` / `nft_transfer_call` and `mt_transfer` / `mt_transfer_call`.

| Request                                     | `msg`          | Refund possible |
| ------------------------------------------- | -------------- | --------------- |
| `FtWithdraw` intent or `ft_withdraw` call   | No (or `null`) | Yes             |
| `FtWithdraw` intent or `ft_withdraw` call   | Yes, as string | No              |
| `MtWithdraw` intent or `mt_withdraw` call   | No (or `null`) | Yes             |
| `MtWithdraw` intent or `mt_withdraw` call   | Yes, as string | No              |
| `NftWithdraw` intent or `nft_withdraw` call | No (or `null`) | Yes             |
| `NftWithdraw` intent or `nft_withdraw` call | Yes, as string | No              |

Why: NEAR is asynchronous and sharded; refunds can only be processed when `ft_transfer` is used. The problem arises when the async call to the token contract (e.g. USDC) fails. Errors inside the Verifier itself leave the balance unchanged.

Recommendation: omit `msg` or set it to `null`. For programmable actions on the receiving contract, withdraw to your own account first and call `ft_transfer_call` from there.

## Storage on the receiving token contract

The receiver needs NEP-145 storage on the token contract. Use the `storage_deposit` field on the withdraw intent or a separate `storage_deposit` intent (`intent-types.md`). Both debit the signer's wNEAR and are never refunded. A `storage_deposit` intent placed before a withdrawal in the same batch is not guaranteed to complete first.

## Events

`ft_withdraw`, `nft_withdraw`, `mt_withdraw`, `native_withdraw` intent events, plus `mt_burn` for the balance decrease. Withdrawal events are emitted when the intent is made and do not prove the cross-contract transfer succeeded (`events.md`).

## Cross-chain withdrawals

Withdrawals to external chains settle through token bridges (https://docs.near-intents.org/integration/bridging/overview.md). Bridging is outside the Verifier docs covered here.

## Mainnet transactions

| Operation                 | Transaction                                                                      |
| ------------------------- | -------------------------------------------------------------------------------- |
| Withdraw by transaction   | https://nearblocks.io/txns/3E8TDSLq2Xn8JZEAdbeX8NGS7Ps6f1EwLeoFxhT7YY3G#enhanced |
| Deposit + swap + withdraw | https://nearblocks.io/txns/BMFcWFReAzbH8okweUio2nNTuVXtMr1hXeaaNR4UhEzS          |
| Execute intents           | https://nearblocks.io/txns/FxpbspXjRQg3gDii18ibp3w7yvbe7MWaDHQfVqVfq7xN#enhanced |
