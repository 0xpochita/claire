# Using NEAR Tokens (wNEAR)

Source: https://docs.near-intents.org/integration/verifier-contract/deposits-and-withdrawals/near-token.md

The Verifier only accepts NEP-141 tokens, so native NEAR must be wrapped before depositing. `wrap.near` converts NEAR to wNEAR 1:1 (reference: https://github.com/near/core-contracts/tree/master/w-near). Inside the Verifier, wNEAR is `nep141:wrap.near`. The 1Click Swap API and other managed integrations wrap for you.

wNEAR is also the currency for storage fees paid from inside the Verifier: the `storage_deposit` intent and the `storage_deposit` field of `ft_withdraw` debit the signer's `nep141:wrap.near` balance (`intent-types.md`).

## 1. Wrap NEAR

Call `near_deposit` on `wrap.near`, attaching the NEAR to wrap. Example wraps 0.01 NEAR.

NEAR CLI:

```bash
near call wrap.near near_deposit '{}' \
  --deposit 0.01 \
  --gas 30000000000000 \
  --useAccount your-account.near \
  --networkId mainnet
```

near-api-js:

```typescript
import { Account, JsonRpcProvider, teraToGas, nearToYocto, KeyPairString } from "near-api-js";

const accountId = "your-account.near";
const privateKey = "ed25519:3D4YudU..." as KeyPairString;

const provider = new JsonRpcProvider({ url: "https://rpc.fastnear.com" });
const account = new Account(accountId, provider, privateKey);

await account.callFunction({
  contractId: "wrap.near",
  methodName: "near_deposit",
  args: {},
  gas: teraToGas("30"),
  deposit: nearToYocto("0.01"),
});
```

## 2. Deposit wNEAR into the Verifier

Call `ft_transfer_call` on `wrap.near`. wNEAR has 24 decimals: 0.01 wNEAR = `10000000000000000000000`.

NEAR CLI:

```bash
near call wrap.near ft_transfer_call \
  '{"receiver_id": "intents.near", "amount": "10000000000000000000000", "msg": ""}' \
  --deposit 0.000000000000000000000001 \
  --gas 100000000000000 \
  --useAccount your-account.near \
  --networkId mainnet
```

near-api-js:

```typescript
await account.callFunction({
  contractId: "wrap.near",
  methodName: "ft_transfer_call",
  args: {
    receiver_id: "intents.near",
    amount: "10000000000000000000000",
    msg: "",
  },
  gas: teraToGas("100"),
  deposit: 1n,
});
```

See `deposits.md` for the `msg` options.

## Getting native NEAR out

The `NativeWithdraw` intent (`native_withdraw`) withdraws native NEAR. There is no direct-call equivalent. Native NEAR transfers cannot fail, so refund rules do not apply (`withdrawals.md`).
