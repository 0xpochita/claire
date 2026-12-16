---
name: privacy-pools
description: Builds on Privacy Pools v2 (0xbow), the compliant shielded pool with notes, commitments, nullifiers, keystore keys, ASP attestation, relayers and ragequit, live on BNB Chain (chainId 56), Ethereum and Citrea, with Sepolia for testing. Covers the TypeScript SDK (@0xbow/privacy-pools-v2-sdk, PoolSessionBuilder, deposit, discoverNotes, prepareWithdraw, relayWithdraw, prepareTransfer, rageQuit), PoolVault, Entrypoint, Keystore, ASPRegistry, PrivacyPoolRelay and RelaySwaps contracts, the relayer /v1 API, ASP API and Groth16 circuits. Use for private deposits, transfers and withdrawals.
---

# Privacy Pools v2

Privacy Pools v2 is a non-custodial shielded pool by 0xbow. One multi-asset pool per chain holds every deposit; value lives in private notes that can be transferred inside the pool (sender, recipient and amount hidden) or withdrawn to any address with no on-chain link to the deposit. Compliance comes from the Association Set Provider (ASP): every deposit is screened and only approved deposit lineages can be spent privately. Ragequit always lets the owner exit publicly, so the ASP cannot freeze funds.

This skill covers the docs at https://docs.privacypools.com and the monorepo https://github.com/0xbow-io/privacy-pools-v2-monorepo (commit `61fac03`, SDK 1.0.2). Details live in `references/`.

## Mental model

| Piece                   | What it is                                                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pool                    | `PoolVault` (funds, state tree, spent nullifiers) behind `Entrypoint` (deposits, asset config, vetting fee). One pool, many assets; native coin is `0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee` |
| Note                    | Unit of value: `{ value, tokenId, label, ownerAddress, noteSecret, ... }`. A balance is a set of notes                                                                                          |
| Commitment              | `Poseidon(Poseidon(Poseidon(ownerAddress, noteSecret), tokenId, value, 0), label)`, inserted into the state tree (LeanIMT depth 22)                                                             |
| Nullifier               | `Poseidon(privateNullifyingKey, commitment)`, published when a note is spent; unlinkable to its commitment                                                                                      |
| Label                   | Deposit lineage `Poseidon(precommitment, depositSecret)`, inherited by every descendant note; the ASP approves labels                                                                           |
| Keys                    | One EIP-712 signature derives `privateNullifyingKey` (spend), `privateRevocableKey` (authorization, rotatable), `viewingPrivateKey` / `viewingPublicKey` (X25519, receive)                      |
| Keystore                | On-chain account registry (depth 18). Registration (`setAuthPolicy` + `setViewingKey`) is required to spend or ragequit, not to deposit                                                         |
| ASP and association set | 0xbow screens each deposit label; a `POSTMAN_ROLE` posts the Merkle root of approved labels to `ASPRegistry`. Spends must prove membership in exactly `latestASPRoot()`                         |
| Relayer                 | Submits transfers and withdrawals, pays gas, takes a signed fee in the moved asset. Proofs bind a processor contract (`PrivacyPoolRelay`), so the relayer cannot redirect funds                 |
| Ragequit                | Public full-value exit to the note owner, sent by the owner, no ASP check, works while paused; reveals the label                                                                                |

Note status: `PENDING` (awaiting ASP or inclusion) to `ACTIVE` (spendable) to `SPENT`; `REJECTED` (ASP refused, ragequit it); `EXIT_PENDING` / `EXITED` after ragequit; `INACTIVE` for drafts.

## Networks

| Network       | chainId  | Notes                                                                                                                                           |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **BNB Chain** | **56**   | Production since 2026-09-01. BNB (min 0.02, max relay fee 2), ppUSDT yield share, FDUSD (not relayed). Swaps via RelaySwaps. ASP root published |
| Ethereum      | 1        | ETH, ppUSDC, ppUSDT, ppETH; swaps                                                                                                               |
| Citrea        | 4114     | cBTC only; no swaps; no ASP root yet (2026-09-22), so only deposits and ragequit work                                                           |
| Sepolia       | 11155111 | Dev set V9, dev ASP `https://api-dev.0xbow.io`, staging relayer                                                                                 |

Production core addresses (identical on BNB Chain, Ethereum, Citrea): PoolVault `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`, Entrypoint `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`, Keystore `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71`, ASPRegistry `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0`, AccessRouter `0x40a6bC296D87f71Ab31Ca3Bfb50513441fBD5160`, PrivacyPoolRelay `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461`, RelaySwaps `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8` (BNB and Ethereum). ASP `https://api-v2.0xbow.io`. Relayer `https://relayer-v2-prod-149184580131.us-east1.run.app`, signer `0x9e2f1B234953F46c6091636290E9035618EA3C07`. BNB Keystore deploy block 119401440. Full tables, tokens, yield and verifiers: [deployments.md](references/deployments.md).

## Install

```bash
npm install @0xbow/privacy-pools-v2-sdk@1.0.2 viem
```

The docs still call the SDK `@privacy-pools-v2/sdk` and say it is partner-only; the monorepo changelog publishes it on npm as `@0xbow/privacy-pools-v2-sdk` (entry points `.`, `./stealth`, `./batch-fee`). Proving is client-side and needs circuit artifacts (`circuitArtifactsDir`, or IPFS via `circuitGatewayUrls` + `DEFAULT_CIRCUIT_MANIFEST`).

## End-to-end flow

1. Derive keys from one EIP-712 signature (`CryptoService.deriveKeysFromSignature`).
2. Build a `PoolSession` with chain, RPC (archive-capable on BNB Chain), `deployment`, ASP URL, relayer, artifacts, wallet.
3. Register on the keystore once (`registerKeystore`, two transactions).
4. Deposit through the Entrypoint; the note is `PENDING`.
5. Wait for ASP approval (often within an hour, up to 7 days); `discoverNotes()` flips it to `ACTIVE`.
6. Withdraw privately through the relayer (`prepareWithdraw` then `relayWithdraw`) to a fresh address, or transfer in-pool (`prepareTransfer` then `relayTransfer`).
7. If the deposit is `REJECTED` (or you cannot wait), `rageQuit` it back to the owner publicly.

Example on BNB Chain (type-checked against `@0xbow/privacy-pools-v2-sdk@1.0.2` with viem 2.45.3, `tsc --strict --skipLibCheck`):

```ts
import { setTimeout as sleep } from "node:timers/promises";
import { createWalletClient, http, keccak256, toBytes, toHex, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc } from "viem/chains";
import {
  APP_IDENTIFIER,
  CryptoService,
  DEFAULT_CIRCUIT_MANIFEST,
  DEFAULT_IPFS_GATEWAY_URLS,
  NoteStatus,
  PoolSessionBuilder,
} from "@0xbow/privacy-pools-v2-sdk";

const NATIVE_BNB = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
const rpcUrl = process.env.BSC_ARCHIVE_RPC_URL!;
const account = privateKeyToAccount(process.env.PRIVATE_KEY as Hex);
const walletClient = createWalletClient({ account, chain: bsc, transport: http(rpcUrl) });
const owner: Address = account.address;

const addressHash = keccak256(toBytes(owner));
const signature = await walletClient.signTypedData({
  domain: {
    name: "Standardized Secret Derivation",
    version: "1",
    verifyingContract: "0x0000000000000000000000000000000000000000",
    salt: keccak256(toHex(APP_IDENTIFIER)),
  },
  types: {
    SecretDerivation: [
      { name: "purpose", type: "string" },
      { name: "addressHash", type: "bytes32" },
    ],
  },
  primaryType: "SecretDerivation",
  message: {
    purpose:
      "This signature is used to deterministically derive application-specific secrets from your master seed. It is not a transaction and will not cost any gas.",
    addressHash,
  },
});

const keys = new CryptoService().deriveKeysFromSignature({
  signature,
  signerAddress: owner,
  addressHash,
  revocableKeyIndex: "0x0",
});

const session = await PoolSessionBuilder.fromConfig({
  chainId: 56,
  rpcUrl,
  ownerAddress: owner,
  deployment: {
    poolAddress: "0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed",
    entrypointAddress: "0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3",
    keystoreAddress: "0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71",
    aspRegistryAddress: "0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0",
    relaySwapsAddress: "0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8",
  },
  deploymentBlock: "0x71debe0",
  protocolKeys: { ...keys, revocableKeyIndex: "0x0" },
  aspUrl: "https://api-v2.0xbow.io",
  relayers: [
    {
      url: "https://relayer-v2-prod-149184580131.us-east1.run.app",
      name: "0xbow",
      chainId: 56,
      chainType: "evm",
      status: "active",
      address: "0x9e2f1B234953F46c6091636290E9035618EA3C07",
      processorAddress: "0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461",
    },
  ],
  circuitGatewayUrls: [...DEFAULT_IPFS_GATEWAY_URLS],
  circuitManifest: DEFAULT_CIRCUIT_MANIFEST,
  persistentStorage: { type: "file", dirPath: "./pp-state" },
  walletInteractor: { type: "viem", walletClient },
}).create();

if (!(await session.isKeystoreRegistered())) {
  await session.registerKeystore();
}

const preparedDeposit = await session.prepareDeposit({
  tokenId: NATIVE_BNB,
  value: "0xb1a2bc2ec50000",
});
const { commitment } = preparedDeposit.pendingNote;
const depositReceipt = await session.executeDeposit(preparedDeposit);
console.log("deposit tx", depositReceipt.txHash);

const findNote = async () =>
  (await session.exportAccount()).notes.find((n) => n.commitment === commitment);
let note = await findNote();
while (!note || note.status === NoteStatus.PENDING) {
  await sleep(60_000);
  await session.discoverNotes();
  note = await findNote();
}

if (note.status === NoteStatus.ACTIVE) {
  const prepared = await session.prepareWithdraw({
    inputCommitments: [note.commitment],
    amount: "0x8e1bc9bf040000",
    tokenId: NATIVE_BNB,
    recipientAddress: process.env.FRESH_ADDRESS as Address,
  });
  const receipt = await session.relayWithdraw(prepared.relayerOptions[0]);
  console.log("withdraw tx", receipt.txHash);
} else if (note.status === NoteStatus.REJECTED) {
  const receipt = await session.rageQuit({ commitment: note.commitment });
  console.log("ragequit tx", receipt.txHash);
}
```

The signed payload is the sample app's `buildSecretDerivationPayload` inlined; it must stay byte-for-byte identical or a different account is derived. `0xb1a2bc2ec50000` is 0.05 BNB; `0x8e1bc9bf040000` (0.04 BNB) is the net amount the recipient gets, the relayer fee comes out of the same note and the rest returns as change. Take the relayer entry from `GET {relayer}/v1/details/evm/56` at runtime (`relayerInfoFromDetails`) rather than hard-coding it.

## Gotchas

- All SDK amounts are `0x` hex strings (`value`, `amount`, `feeAmount`), never bigint or decimals; relayer quote fields are decimal strings.
- The SDK's `DEPLOYMENTS` table holds Sepolia only; production chains need `deployment` (1.0.2 also expects `relaySwapsAddress`). SDK, circuit keys, on-chain verifiers and addresses must be one set; mismatches give `PoolVault_InvalidTransactProof`. 1.0.1 moved to ceremony keys and ships `RotateVerifiers.s.sol`.
- Register before spending. Deposits work unregistered, but the note cannot be spent or ragequit until the owner registers ("Leaf not found in tree").
- The proof binds `processor` and `context = keccak256(transactParams, noteData)`: use the relayer's `processorAddress` (PrivacyPoolRelay), your wallet for self-relay (`prepareWithdraw` defaults to the zero address), RelaySwaps for swaps, the PPRouter for yield unwraps. Any change after proving reverts `PoolVault_ProofContextMismatch` / `PoolVault_InvalidProcessor`.
- Quotes live about 60 to 90 seconds; proving can outlast them. On `FeeCommitmentExpired` or a relayer rejection, re-prepare (re-quote and re-prove); cap retries.
- A new ASP root invalidates in-flight transact proofs (`PoolVault_InvalidASPRoot`). Ragequit ignores the ASP root.
- Max 5 inputs and 5 outputs per transact; the SDK makes one recipient and one change note per distinct label, so at most two labels per call. More notes: batch withdraw (up to 10 proofs, production relay only).
- Unregistered recipients throw `RecipientViewingKeyUnregistered`; opt in with `allowOutOfBandFallback: true` and hand over the `noteSecret`.
- Discovery without `aspUrl` scans `eth_getLogs` from genesis at 10k blocks per page; set `deploymentBlock` / `fromBlock`. The public BNB RPC serves no `eth_getLogs`; Citrea needs ranges of 1000 blocks or fewer.
- Without `persistentStorage` notes live in memory only. `exportAccount()` contains every `noteSecret`. Never persist derived keys.
- `createdAtBlock` is a block timestamp, not a block number.
- `NoteStatus` is a string enum; compare with `NoteStatus.ACTIVE` in strict TypeScript. `PoolSessionBuilder.create()` is typed as the core `PoolSession`; `yieldFor` lives on `EvmPoolSession`.
- Withdrawals and deposits are public (address and amount). Withdraw to a fresh address and avoid withdrawing an exact, unusual full balance.
- Ragequit publishes the label, commitment and owner, links back to the deposit, pays the yield share (not the underlying) for yield notes, and cannot reach unclaimed payment-request notes.
- Errors: docs say only seven error classes are runtime exports (branch on `error.name`); SDK 1.0.2 exports all of them. `error.name` works on both.

## References

| File                                                           | Read when                                                                                                                                            |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [references/quickstart.md](references/quickstart.md)           | Sepolia quickstart, single deposit and withdraw recipe, local setup, integration architecture rules                                                  |
| [references/concepts.md](references/concepts.md)               | Notes, statuses, commitments, nullifiers, keys and derivation payload, trees, delivery modes, disclosure, stealth, yield, threat model               |
| [references/operations.md](references/operations.md)           | Code for deposit, transfer, withdraw, batch, stealth, swap, reshield, swap-and-deposit, yield, ragequit, keystore, notes, payment requests, receipts |
| [references/sdk.md](references/sdk.md)                         | Package names, builder config and overrides, every PoolSession method signature, core types, services, runtime exports, stealth subpath, errors      |
| [references/deployments.md](references/deployments.md)         | Every address per network (BNB first), tokens, yield, ASP keys, relayer config, staging entries                                                      |
| [references/relayer.md](references/relayer.md)                 | Relayer `/v1` details, quote and relay endpoints, request and response fields, fees, rate limits, processor routing, running a relayer               |
| [references/asp.md](references/asp.md)                         | ASP endpoints, attestation timeline, label status, root verification                                                                                 |
| [references/contracts.md](references/contracts.md)             | Solidity interfaces, structs, events, behaviour, roles, revert selectors, build and test                                                             |
| [references/contracts-abi.md](references/contracts-abi.md)     | Generated selector, event topic and error tables for every contract, role constants                                                                  |
| [references/circuits.md](references/circuits.md)               | Deposit, transact NxM and ragequit signals, ceremony, artifact layout, loaders and manifest                                                          |
| [references/troubleshooting.md](references/troubleshooting.md) | Error-to-fix table and debugging steps                                                                                                               |
| [references/monorepo.md](references/monorepo.md)               | Repository layout, packages, build and test commands, sample scripts, CI, licensing                                                                  |
| [references/stellar.md](references/stellar.md)                 | Soroban contracts, Stellar testnet contract ids, Stellar SDK                                                                                         |
