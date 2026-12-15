# Intents SDK (@defuse-protocol/intents-sdk)

Source: https://docs.near-intents.org/integration/devkit/intents-sdk.md, https://github.com/defuse-protocol/sdk-monorepo/tree/main/packages/intents-sdk (README, fetched 2026-12), npm registry metadata for `@defuse-protocol/intents-sdk`

Low-level TypeScript library for signing and publishing intents to the NEAR Intents relayer, tracking settlement, and withdrawing from NEAR Intents to external chains through HOT, PoA and Omni bridges. For cross-chain swaps with a deposit address, use the 1Click Swap API instead (see near-intents-1click-api).

| Feature                                | Status                                           |
| -------------------------------------- | ------------------------------------------------ |
| Intent execution (sign, submit, track) | Supported                                        |
| Deposits into NEAR Intents             | Not implemented. Use bridge interfaces directly. |
| Withdrawals to external chains         | Supported                                        |

## Install

```bash
npm install @defuse-protocol/intents-sdk --save-exact
```

`--save-exact` is what the docs prescribe; the package is pre-1.0 (0.98.0 on npm at time of writing). Dependencies include `near-api-js` `^4.0.0 || ^5.0.0` and `viem` `^2.0.0`; peer `typescript ^5`. Install `near-api-js` yourself to build a `KeyPair`.

## Constructor: new IntentsSDK(options)

| Option          | Required                               | Description                                                                                                          |
| --------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `referral`      | Yes                                    | Referral code. The README says "Only referral is required".                                                          |
| `intentSigner`  | No at construction, yes before signing | Signer from one of the factory functions. Can be set later with `sdk.setIntentSigner(signer)`.                       |
| `rpc`           | No                                     | RPC URLs per chain, keyed by `Chains` enum: `{ [Chains.Near]: [...], [Chains.Polygon]: [...], [Chains.BNB]: [...] }` |
| `bridgeConfigs` | No                                     | Per-route config keyed by `RouteEnum`, e.g. prefunded fees.                                                          |

```typescript
import { IntentsSDK, createIntentSignerNearKeyPair, Chains } from "@defuse-protocol/intents-sdk";
import { KeyPair } from "near-api-js";

const sdk = new IntentsSDK({
  referral: "your-referral-code",
  intentSigner: createIntentSignerNearKeyPair({
    signer: KeyPair.fromString("your-private-key"),
    accountId: "your-account.near",
  }),
  rpc: {
    [Chains.Near]: ["https://rpc.mainnet.near.org"],
    [Chains.Polygon]: ["https://polygon-rpc.com"],
    [Chains.BNB]: ["https://bsc-dataseed.binance.org"],
  },
});
```

The README table of contents lists a "Feature Flags" section, but no such section exists in the README.

## Intent signers

| Standard      | Factory                                                         | Notes                              |
| ------------- | --------------------------------------------------------------- | ---------------------------------- |
| `nep413`      | `createIntentSignerNEP413()`, `createIntentSignerNearKeyPair()` | Almost all NEAR wallets support it |
| `erc191`      | `createIntentSignerViem()`                                      | Viem only; Ethers.js "coming"      |
| `raw_ed25519` | none                                                            | Protocol-level only                |
| `webauthn`    | none                                                            | Protocol-level only                |
| `ton_connect` | none                                                            | Protocol-level only                |

```typescript
import {
  createIntentSignerNearKeyPair,
  createIntentSignerNEP413,
  createIntentSignerViem,
} from "@defuse-protocol/intents-sdk";
import { KeyPair } from "near-api-js";
import { privateKeyToAccount } from "viem/accounts";

const nearSigner = createIntentSignerNearKeyPair({
  signer: KeyPair.fromString("your-private-key"),
  accountId: "your-account.near",
});

const nep413Signer = createIntentSignerNEP413({
  signMessage: async (nep413Payload, nep413Hash) => {
    return {
      publicKey: "ed25519:YourPublicKey",
      signature: "base64-encoded-signature",
    };
  },
  accountId: "your-account.near",
});

const viemSigner = createIntentSignerViem({ signer: privateKeyToAccount("0x...") });

sdk.setIntentSigner(viemSigner);
```

`createIntentSignerNEP413` is the hook for browser NEAR wallets: implement `signMessage` with the wallet's NEP-413 signing and return `{ publicKey, signature }`.

## Asset identifiers

| Format                        | Meaning                |
| ----------------------------- | ---------------------- |
| `nep141:<contract>`           | NEP-141 fungible token |
| `nep245:<contract>:<tokenId>` | NEP-245 multi-token    |

The asset ID determines the withdrawal route and destination chain.

| Example                                                            | Asset                      |
| ------------------------------------------------------------------ | -------------------------- |
| `nep141:usdt.tether-token.near`                                    | USDT on NEAR               |
| `nep141:wrap.near`                                                 | Wrapped NEAR (native NEAR) |
| `nep245:v2_1.omni.hot.tg:137_qiStmoQJDQPTebaPjgx5VBxZv6L`          | Polygon USDC via HOT       |
| `nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near` | Base USDC via PoA          |
| `nep141:eth.bridge.near`                                           | ETH via Omni Bridge        |

`sdk.parseAssetId(assetId)` returns `{ bridgeName, blockchain, contractId, standard }` and throws if unsupported.

## Methods

| Method                                                                            | Purpose                                                                                                                                          | Returns                                                                           |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `processWithdrawal({ withdrawalParams, feeEstimation?, intent? })`                | End-to-end: estimate fee, validate, sign, publish, wait for settlement and destination tx. `withdrawalParams` may be an object or array (batch). | `{ intentHash, intentTx, destinationTx }` (`destinationTx` is an array for batch) |
| `estimateWithdrawalFee({ withdrawalParams })`                                     | Fee estimate; single or array. Runs `validateWithdrawal` internally and throws on invalid params.                                                | `FeeEstimation` or `FeeEstimation[]` (`amount`, `underlyingFees`)                 |
| `signAndSendWithdrawalIntent({ withdrawalParams, feeEstimation, intent? })`       | Sign and publish only                                                                                                                            | `{ intentHash }`                                                                  |
| `signAndSendIntent({ intents, signer?, onBeforePublishIntent?, signedIntents? })` | Sign and publish arbitrary intent primitives                                                                                                     | `{ intentHash }`                                                                  |
| `waitForIntentSettlement({ intentHash })`                                         | Wait until settled on NEAR                                                                                                                       | `intentTx` (has `hash`)                                                           |
| `getIntentStatus({ intentHash })`                                                 | One-shot status                                                                                                                                  | `{ status, txHash? }`                                                             |
| `waitForWithdrawalCompletion({ withdrawalParams, intentTx, signal? })`            | Wait for all destination txs                                                                                                                     | destination tx result(s); check `'hash' in result`                                |
| `createWithdrawalCompletionPromises({ withdrawalParams, intentTx, signal? })`     | One independent promise per withdrawal; `promises[i]` matches `withdrawalParams[i]`                                                              | `Promise[]`                                                                       |
| `invalidateNonces({ nonces, signer? })`                                           | Revoke previously signed payloads (mainly solvers)                                                                                               |                                                                                   |
| `intentBuilder()`                                                                 | Fluent `IntentPayloadBuilder`                                                                                                                    | builder                                                                           |
| `setIntentSigner(signer)`                                                         | Set default signer                                                                                                                               |                                                                                   |
| `parseAssetId(assetId)`                                                           | Asset info                                                                                                                                       | object                                                                            |

### Withdrawal params

| Field                | Type         | Description                                                                               |
| -------------------- | ------------ | ----------------------------------------------------------------------------------------- |
| `assetId`            | `string`     | `nep141:` / `nep245:` asset ID                                                            |
| `amount`             | `bigint`     | Smallest units (e.g. `1000000n` = 1 USDT, 6 decimals)                                     |
| `destinationAddress` | `string`     | Address on the destination chain                                                          |
| `feeInclusive`       | `boolean`    | `false`: amount excludes fees. `true`: fee is taken from amount and must be less than it. |
| `routeConfig`        | route config | Optional; required for `virtual_chain`. Build with factory functions.                     |

When `amount` is `0n` and `feeInclusive` is `false`, minimum-amount validation is skipped (useful for fee-only estimates).

### Withdrawal example

```typescript
const result = await sdk.processWithdrawal({
  withdrawalParams: {
    assetId: "nep141:usdt.tether-token.near",
    amount: 1000000n,
    destinationAddress: "0x742d35Cc6634C0532925a3b8D84B2021F90a51A3",
    feeInclusive: false,
  },
});

console.log(result.intentHash, result.intentTx.hash, result.destinationTx);
```

Step by step:

```typescript
const withdrawalParams = {
  assetId: "nep141:usdt.tether-token.near",
  amount: 1000000n,
  destinationAddress: "0x742d35Cc6634C0532925a3b8D84B2021F90a51A3",
  feeInclusive: false,
};

const feeEstimation = await sdk.estimateWithdrawalFee({ withdrawalParams });
const { intentHash } = await sdk.signAndSendWithdrawalIntent({ withdrawalParams, feeEstimation });
const intentTx = await sdk.waitForIntentSettlement({ intentHash });
const completion = await sdk.waitForWithdrawalCompletion({
  withdrawalParams,
  intentTx,
  signal: AbortSignal.timeout(10 * 60 * 1000),
});

if ("hash" in completion) {
  console.log(completion.hash);
}
```

If the result has no `hash`, completion is not trackable for that bridge.

### Batch withdrawals

Pass an array to `withdrawalParams`; one intent covers all. Wait either with `waitForWithdrawalCompletion` (blocks on the slowest, e.g. Bitcoin ~1h) or `createWithdrawalCompletionPromises` (Solana ~2s resolves independently). Persist `{ withdrawalParams, intentTx }` to recreate promises after a restart.

```typescript
const promises = sdk.createWithdrawalCompletionPromises({
  withdrawalParams,
  intentTx,
  signal: AbortSignal.timeout(30_000),
});

const results = await Promise.allSettled(promises);
```

Both wait methods run until completion or a chain-specific p99 timeout, which throws `PollTimeoutError`. Use `AbortSignal.timeout()` to shorten.

### Custom intents

```typescript
const { intentHash } = await sdk.signAndSendIntent({
  intents: [
    {
      intent: "transfer",
      receiver_id: "recipient.near",
      tokens: { "usdt.tether-token.near": "1000000" },
    },
  ],
});

const intentTx = await sdk.waitForIntentSettlement({ intentHash });
```

Note the token key in `transfer` intents is the contract ID without the `nep141:` prefix in this example, and the amount is a string. For the full set of intent primitives see near-intents-verifier-contract.

### Intent status values

| Status                   | Meaning                                    |
| ------------------------ | ------------------------------------------ |
| `PENDING`                | Published, not yet processed               |
| `TX_BROADCASTED`         | Being processed, transaction broadcasted   |
| `SETTLED`                | Completed; `txHash` available              |
| `NOT_FOUND_OR_NOT_VALID` | Not found or invalid; not executed onchain |

### onBeforePublishIntent hook

Type `OnBeforePublishIntentHook`. Receives `{ intentHash, intentPayload, multiPayload, relayParams }`. Called before publishing; may be async; if it throws, the operation fails. Pass it as `signAndSendIntent({ onBeforePublishIntent })` or `processWithdrawal({ intent: { onBeforePublishIntent } })` / `signAndSendWithdrawalIntent({ intent: { onBeforePublishIntent } })`. Use it to persist the intent hash before publishing.

### Atomic multi-intent publishing

```typescript
await sdk.signAndSendIntent({
  intents: [
    {
      intent: "transfer",
      receiver_id: "alice.near",
      tokens: { "usdt.tether-token.near": "1000000" },
    },
  ],
  signedIntents: {
    before: [preSigned1],
    after: [preSigned2],
  },
});
```

Order: `before` -> new intent -> `after`, atomically. The returned `intentHash` is for the new intent only. Also available as `processWithdrawal({ intent: { signedIntents } })`. Pre-signed items are `MultiPayload`.

### Intent payload builder

For backends generating payloads for users to sign (e.g. with MetaMask):

```typescript
const payload = await sdk
  .intentBuilder()
  .setSigner("0x742d35cc6634c0532925a3b8d84b2021f90a51a3")
  .setDeadline(new Date(Date.now() + 5 * 60 * 1000))
  .addIntent({
    intent: "transfer",
    tokens: { "token.near": "100" },
    receiver_id: "receiver.near",
  })
  .build();
```

Custom nonce: fetch `current_salt` from `intents.near` and encode with `VersionedNonceBuilder.encodeNonce(saltBytes, deadline)`, then `sdk.intentBuilder().setNonce(versionedNonce)`. The nonce deadline must not exceed the intent deadline.

```typescript
import { VersionedNonceBuilder } from "@defuse-protocol/intents-sdk";

const versionedNonce = VersionedNonceBuilder.encodeNonce(
  Uint8Array.from(Buffer.from(saltHex, "hex")),
  new Date(Date.now() + 5 * 60 * 1000),
);
```

## Routes and bridges

`RouteEnum` (path) vs `BridgeNameEnum` (operator).

| `RouteEnum`        | Value               | Assets                                 | Notes                                                                                              |
| ------------------ | ------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `HotBridge`        | `hot_bridge`        | NEP-245 from `v2_1.omni.hot.tg`        | Stellar destinations validated for trustlines                                                      |
| `PoaBridge`        | `poa_bridge`        | NEP-141 ending `.omft.near`            | Per-token minimum withdrawal                                                                       |
| `OmniBridge`       | `omni_bridge`       | NEP-141 supported by the Omni relayer  | Some `.omft.near` tokens migrated; tracked in `POA_TOKENS_MIGRATED_TO_OMNI_BRIDGE` and auto-routed |
| `NearWithdrawal`   | `near_withdrawal`   | NEP-141 on NEAR incl. `wrap.near`      | No minimum                                                                                         |
| `VirtualChain`     | `virtual_chain`     | NEP-141 with Aurora Engine integration | Requires `routeConfig` with `auroraEngineContractId`; no minimum                                   |
| `InternalTransfer` | `internal_transfer` | All NEP-141 and NEP-245                | Between Intents users; no minimum                                                                  |

| `BridgeNameEnum` | Value  |
| ---------------- | ------ |
| `Hot`            | `hot`  |
| `Poa`            | `poa`  |
| `Omni`           | `omni` |
| `None`           | `null` |

Route config factories:

```typescript
import {
  createVirtualChainRoute,
  createNearWithdrawalRoute,
  createInternalTransferRoute,
} from "@defuse-protocol/intents-sdk";

const virtualChainRoute = createVirtualChainRoute("0x4e45415f.c.aurora", null);
const nearWithdrawalRoute = createNearWithdrawalRoute("Custom withdrawal message");
const internalTransferRoute = createInternalTransferRoute();

await sdk.processWithdrawal({
  withdrawalParams: {
    assetId: "nep141:a35923162c49cf95e6bf26623385eb431ad920d3.factory.bridge.near",
    amount: BigInt("1000000"),
    destinationAddress: "0x742d35Cc6634C0532925a3b8D84B2021F90a51A3",
    feeInclusive: false,
    routeConfig: virtualChainRoute,
  },
});
```

`createVirtualChainRoute(auroraEngineContractId, proxyTokenContractId | null)`, `createNearWithdrawalRoute(message?)`.

## Fees

Bridge fees (relayer fee, NEAR storage deposit) are paid in a fee asset: NEAR, or the destination chain's native token for HOT Bridge. By default the SDK quotes a swap of part of the withdrawn token into the fee asset and includes it in `feeEstimation.amount`.

Prefunded fees (`bridgeConfigs`), supported on `RouteEnum.HotBridge`, `RouteEnum.OmniBridge`, `RouteEnum.NearWithdrawal`, `RouteEnum.VirtualChain`:

| Option                | Description                                                                  |
| --------------------- | ---------------------------------------------------------------------------- |
| `prefundedFeesTokens` | Asset IDs whose withdrawal fees are prefunded                                |
| `feesPrefunded`       | `true`: prefunded for all tokens on the route; `prefundedFeesTokens` ignored |

With prefunding, no quote is requested, `feeEstimation.amount` is `0n`, and `feeEstimation.underlyingFees` are paid from your fee-asset balance. Exception: when withdrawing the fee asset itself (e.g. `nep141:wrap.near`, or HOT destination native token), and for Omni Bridge UTXO fees (e.g. BTC), the fee is still deducted from the withdrawal.

```typescript
import { IntentsSDK, RouteEnum } from "@defuse-protocol/intents-sdk";

const sdk = new IntentsSDK({
  referral: "your-referral-code",
  bridgeConfigs: {
    [RouteEnum.HotBridge]: { feesPrefunded: true },
    [RouteEnum.OmniBridge]: { prefundedFeesTokens: ["nep141:usdt.tether-token.near"] },
  },
});
```

## Errors

| Error                                  | Fields                                    | When                                                                       |
| -------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------- |
| `FeeExceedsAmountError`                | `feeEstimation.amount`, `amount`          | `feeInclusive: true` and fee >= amount                                     |
| `MinWithdrawalAmountError`             | `minAmount`, `requestedAmount`, `assetId` | Below PoA minimum (e.g. Zcash: minimum typically 1.0 ZEC plus 0.2 ZEC fee) |
| `TrustlineNotFoundError`               | `assetId`, `destinationAddress`           | HOT Bridge to Stellar without trustline                                    |
| `TokenNotFoundInDestinationChainError` | `token`, `destinationChain`               | Omni Bridge token not deployed on destination                              |
| `PollTimeoutError`                     |                                           | Completion wait exceeded chain p99 timeout                                 |

```typescript
import { FeeExceedsAmountError, MinWithdrawalAmountError } from "@defuse-protocol/intents-sdk";

try {
  await sdk.processWithdrawal({ withdrawalParams });
} catch (error) {
  if (error instanceof FeeExceedsAmountError) {
    console.log(error.feeEstimation.amount, error.amount);
  } else if (error instanceof MinWithdrawalAmountError) {
    console.log(error.minAmount, error.requestedAmount, error.assetId);
  }
}
```

## Supported networks

Withdrawals to 20+ chains; the README defers to the Chain Support page of the NEAR Intents docs (https://docs.near-intents.org/resources/chain-support.md).
