# Deposits

Source: https://docs.near-intents.org/integration/verifier-contract/deposits-and-withdrawals/deposits.md

Depositing moves tokens from a NEAR account into the Verifier's internal ledger, where intents can use them.

Accepted standards:

| Standard             | Receiver interface         | Call on the token contract                  |
| -------------------- | -------------------------- | ------------------------------------------- |
| NEP-141 fungible     | `FungibleTokenReceiver`    | `ft_transfer_call`                          |
| NEP-171 non-fungible | `NonFungibleTokenReceiver` | `nft_transfer_call` (same `msg` rules)      |
| NEP-245 multi token  | `MultiTokenReceiver`       | `mt_batch_transfer_call` (same `msg` rules) |

Do not send native NEAR to `intents.near`. Wrap it into wNEAR first (`near-token.md`).

## Fungible token deposit (NEP-141)

Any NEP-141 token can be deposited. List NEP-141 contracts already deposited into the Verifier:

```bash
curl -s https://1click.chaindefuser.com/v0/tokens | jq -r '.[] | select(.blockchain == "near") | [.symbol, (.price | tostring), .contractAddress] | @tsv' | column -t -s $'\t'
```

NEAR CLI:

```bash
near call <token-contract> ft_transfer_call \
  '{"receiver_id": "intents.near", "amount": "<amount>", "msg": ""}' \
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
  contractId: "<token-contract>",
  methodName: "ft_transfer_call",
  args: {
    receiver_id: "intents.near",
    amount: "<amount>",
    msg: "",
  },
  gas: teraToGas("100"),
  deposit: 1n,
});
```

| Parameter          | Description                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<token-contract>` | NEP-141 contract you deposit from, e.g. `wrap.near` (wNEAR), `eth.bridge.near` (ETH)                                                                          |
| `receiver_id`      | Always `intents.near`                                                                                                                                         |
| `amount`           | Smallest unit; decimals vary (wNEAR 24, USDC 6)                                                                                                               |
| `msg`              | Who owns the tokens after deposit, optionally intents to run (below)                                                                                          |
| deposit            | `1` yoctoNEAR, required by NEP-141 for `ft_transfer_call`                                                                                                     |
| gas                | Must cover the cross-contract call to the Verifier plus any promises the deposit triggers (e.g. `execute_intents`). `100` Tgas is enough for a simple deposit |

## The `msg` parameter

`msg` is always a string, even when it holds JSON. Escape it correctly.

| Format                       | Effect                         | Example `msg`                                                                                   |
| ---------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------- |
| Empty or omitted             | Credits the transaction sender | `""`                                                                                            |
| Account ID string            | Credits another account        | `"bob.near"`                                                                                    |
| `DepositMessage` JSON string | Advanced options               | `"{\"receiver_id\": \"charlie.near\", \"execute_intents\": [...], \"refund_if_fails\": false}"` |

`DepositMessage` fields:

| Field             | Description                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `receiver_id`     | Account ID taking ownership                                                                               |
| `execute_intents` | List of intents to execute after the deposit                                                              |
| `refund_if_fails` | When `false` (default), intents run as a detached promise, so their failure is decoupled from the deposit |

The docs show `execute_intents: [...]` without spelling out its element type; presumably signed `MultiPayload` objects as in `execute_intents` (`signing-intents.md`). Confirm against the mainnet "Deposit + execute intents" transaction below.

Full call example with `DepositMessage`:

```json
{
  "receiver_id": "intents.near",
  "amount": "1000",
  "msg": "{\"receiver_id\": \"charlie.near\", \"execute_intents\": [...], \"refund_if_fails\": false}"
}
```

## After depositing

- Balance increases emit `mt_mint` (`events.md`).
- Check balances with `mt_balance_of` (`balances-and-token-ids.md`). NEP-141 tokens appear as `nep141:<contract>`.

## Mainnet transactions

| Operation                 | Transaction                                                                      |
| ------------------------- | -------------------------------------------------------------------------------- |
| Deposit tokens            | https://nearblocks.io/txns/DWv4AkrLxnbJV6paqSFR3Tt42SdVAtunBbEi2XATdXTW#enhanced |
| Deposit + execute intents | https://nearblocks.io/txns/Bn3iC9B1uUJrX59x7cfxngY1E159HspzTCyyDVwx5DMJ          |
| Deposit + swap + withdraw | https://nearblocks.io/txns/BMFcWFReAzbH8okweUio2nNTuVXtMr1hXeaaNR4UhEzS          |
