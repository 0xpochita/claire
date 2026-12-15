# Account Abstraction

Source: https://docs.near-intents.org/integration/verifier-contract/account-abstraction.md, https://docs.near-intents.org/integration/verifier-contract/introduction.md

Users do not need a NEAR account to use NEAR Intents. The Verifier (`intents.near`) identifies every user by a NEAR `AccountId` and keeps its own mapping of account IDs to public keys. Any registered key can sign intents for the account. Wallets from all supported chains can sign; the Verifier derives an account from the public key.

## Account types

### Named accounts

Human-readable IDs such as `alice.near`.

- Before signing intents, register a public key by calling `add_public_key` on `intents.near` from that named NEAR account.
- Others can deposit or transfer to a named account before a key is registered; the owner just cannot sign intents until a key is added.

### Implicit accounts

Derived automatically from the signing public key. No registration, no new wallet. The corresponding public key is added by default.

| Curve | Account format                        | Example                                                            |
| ----- | ------------------------------------- | ------------------------------------------------------------------ |
| EdDSA | 64-character hex (Implicit NEAR)      | `8c5cba35f5b4db9579c39175ad34a9275758eb29d4866f395ed1a5b5afcb9ffc` |
| ECDSA | Ethereum-style address (Implicit Eth) | `0x85d456B2DfF1fd8245387C0BfB64Dfb700e98Ef3`                       |

- Cosmos (ECDSA) wallets get an Implicit Eth address in `intents.near`.
- Solana or TON (EdDSA) wallets get Implicit NEAR addresses.
- Addresses cannot be differentiated by chain: only the signature and public key are known. Even the signing standard (NEP-413, EIP-712) leaves ambiguity when one seed phrase is imported into several wallets.
- If an implicit account's private key leaks, rotate the public key in the Verifier manually.

## Account keys

An account can hold multiple public keys. Each key has full control and can add or remove other keys, either through NEAR transactions or signed intents. Key and signature encodings per curve are in `signing-intents.md`.

NEAR background: NEAR accounts have Full Access Keys (complete control) and Function Call Keys (restricted to specific contracts). Registering a key with the Verifier associates it with your account ID for intent verification.

### Add a public key via transaction

Contract method `add_public_key`, called from the account itself, `1` yoctoNEAR attached, `100` Tgas in the docs.

| Arg          | Description                              |
| ------------ | ---------------------------------------- |
| `public_key` | Key to register, e.g. `ed25519:<base58>` |

NEAR CLI:

```bash
near contract call-function as-transaction \
  intents.near add_public_key json-args '{
    "public_key": "ed25519:<base58>"
  }' prepaid-gas '100.0 Tgas' attached-deposit '1 yoctoNEAR' \
  sign-as <ACCOUNT_ID> network-config mainnet sign-with-keychain send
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
  methodName: "add_public_key",
  args: {
    public_key: "ed25519:<base58>",
  },
  gas: teraToGas("100"),
  deposit: 1n,
});
```

Removal uses `remove_public_key(public_key)` called from the same NEAR account.

### Add a public key via signed intent

```json
{
  "signer_id": "<ACCOUNT_ID>",
  "intents": [
    {
      "intent": "add_public_key",
      "public_key": "<PUBLIC_KEY_OF_USER>"
    }
  ]
}
```

The `remove_public_key` intent has the same shape. Full payload and signing in `intent-types.md`.

## Authentication flow for frontends

1. **Connect wallet.** Get the user's account ID or address.
2. **Check key registration.** Named accounts only: check whether the public key is registered with the Verifier; if not, call `add_public_key` on `intents.near`. Implicit accounts skip this step. The docs do not name a view method for checking registration.
3. **Sign and submit intents.** The wallet signs the intent payload. The signed intent is published to the Solver Relay, which coordinates with market makers and settles on-chain via `execute_intents`.

## Key rotation

When a user removes a Full Access Key from their NEAR account, also unregister it on `intents.near` with `remove_public_key(public_key)` from that NEAR account. This can be automated by adding a function-call key ("FunctionalKey" in the docs) to the NEAR account and calling it whenever a key deletion is detected on-chain.

## Events

`public_key_added` and `public_key_removed` (see `events.md`).

## Mainnet transactions

| Operation         | Transaction                                                                       |
| ----------------- | --------------------------------------------------------------------------------- |
| Add public key    | https://nearblocks.io/txns/FBTRk6jRUSW3E1SjBfYbA71DhN5xTX1yE2foy98TafrM#execution |
| Remove public key | https://nearblocks.io/txns/69XiJcRtipZ2i8bkHHgCaSAkswd8Lt6VxiJuM8dKq9qn#execution |
