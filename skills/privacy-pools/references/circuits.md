# Circuits and proving artifacts

Source: https://docs.privacypools.com/protocol/circuits/deposit, https://docs.privacypools.com/protocol/circuits/transact, https://docs.privacypools.com/protocol/circuits/ragequit, https://docs.privacypools.com/protocol/circuits/helpers, https://docs.privacypools.com/sdk/circuit-artifacts, https://docs.privacypools.com/guides/integration-architecture, monorepo `packages/circuits` (`README.md`, `CEREMONY.md`, `circuits.json`, `circuits/templates/*.circom`), `packages/core-sdk/src/constant/CircuitArtifacts.ts`, `packages/contracts/src/libraries/ProofLibV2.sol`, `CHANGELOG.md`

Groth16 over BN254, Circom 2.1.9 / Circomkit, Poseidon hashing. 27 circuits: `deposit`, `ragequit`, and `transact_NxM` for every N, M in 1..5 (no 5x6 or 6x6). Each deployment has its own verifier contracts; SDK, zkeys, verifiers and addresses must belong to one deployment set.

## Deposit

Template `Deposit` (`circuits.json`: file `deposit`, pubs `tokenId`, `value`, `context`).

| Signal             | Kind          | Meaning                                                         |
| ------------------ | ------------- | --------------------------------------------------------------- |
| `outputCommitment` | public output | full note commitment                                            |
| `tokenId`          | public input  | asset address as uint256 (160-bit range check)                  |
| `value`            | public input  | amount (128-bit range check)                                    |
| `context`          | public input  | `uint256(keccak256(abi.encode(noteData))) % SNARK_SCALAR_FIELD` |
| `noteAddressHash`  | private       | `Poseidon(ownerAddress, noteSecret)` computed outside           |
| `depositSecret`    | private       | SDK `generateSecret` scalar; only used here                     |

Constraints: `precommitment = Poseidon(noteAddressHash, tokenId, value, 0)`, `label = Poseidon(precommitment, depositSecret)`, `outputCommitment = Poseidon(precommitment, label)`. On-chain `DepositProof.pubSignals` is `uint256[4]`: `[outputCommitment, tokenId, value, context]`. Wrong key set: `PoolVault_InvalidDepositProof`.

## Transact (NxM)

Template `Transact(nInputs, mOutputs, stateMaxDepth 22, keystoreMaxDepth 18, associationSetMaxDepth 18)`; `circuits.json` pubs `stateRoot`, `keystoreRoot`, `associationSetRoot`, `amountOut`, `tokenIdOut`, `context`.

| Signal                                                                                                                                                                                                                                     | Kind                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| `nullifierHashes[nInputs]`, `outputCommitments[mOutputs]`                                                                                                                                                                                  | public outputs             |
| `stateRoot`, `keystoreRoot`, `associationSetRoot`, `amountOut` (0 for pure transfer), `tokenIdOut` (0 for pure transfer), `context`                                                                                                        | public inputs              |
| `ownerAddress`, `privateNullifyingKey`, `privateRevocableKey`, `keystoreLeafIndex`, `keystoreSiblings[18]`, `keystoreTreeDepth`                                                                                                            | private, one set per proof |
| `noteSecret[n]`, `value[n]`, `label[n]`, `tokenId` (shared), `stateLeafIndex[n]`, `stateSiblings[n][22]`, `stateTreeDepth[n]`, `associationSetLeafIndex[n]`, `associationSetSiblings[n][18]`, `associationSetTreeDepth[n]`, `timestamp[n]` | private, per input         |
| `outputNoteAddressHash[m]`, `outputValue[m]`, `outputLabel[m]`                                                                                                                                                                             | private, per output        |

- Input commitments are recomputed in-circuit; state leaf is `Poseidon(COMMITMENT_LEAF_TAG, commitment, timestamp)`.
- Value conservation: sum(inputs) = sum(outputs) + `amountOut`; per label, outputs never exceed inputs; every output label inherited from an input (enforced also for zero-value outputs); 128-bit range checks.
- SDK convention: one recipient note and one change note per distinct label, so one label needs 2 outputs (1x2, 2x2), two labels need 4 (2x4, 3x4, ...), three labels do not fit.
- `context` binds `keccak256(abi.encode(transactParams, noteData))` reduced into the field; with RelaySwaps it covers the swap routing.
- On-chain `TransactProof.pubSignals` is `uint256[][]` with layout `[nullifierHashes[], outputCommitments[], [stateRoot], [keyRegistryRoot], [associationSetRoot], [amountOut], [tokenIdOut], [context]]`. The relayer accepts the flat snarkjs array of length N + M + 6.
- `TransactVerifierRouter` keeps one verifier per `(N, M)`; read with `PoolVault.verifiers(keccak256(abi.encode(n, m)))`; unknown shape reverts `TransactVerifierRouter_UnsupportedCircuitConfiguration`.
- Depth mismatch between SDK witness and circuit: "Too many values for input signal keystoreSiblings".

## Ragequit

Template `Ragequit(18)`; pubs `keystoreRoot`, `ownerAddress`, `value`, `tokenId`, `label`.

| Signal                                                                                                                                        | Kind           |
| --------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `nullifierHash`, `commitment`                                                                                                                 | public outputs |
| `keystoreRoot`, `ownerAddress` (forced recipient), `value` (full note), `tokenId`, `label`                                                    | public inputs  |
| `noteSecret`, `metadata` (0), `privateNullifyingKey`, `privateRevocableKey`, `keystoreLeafIndex`, `keystoreSiblings[18]`, `keystoreTreeDepth` | private        |

Proves keystore inclusion of `Poseidon(ownerAddress, Poseidon(privateNullifyingKey), Poseidon(0, privateRevocableKey))` and recomputes the commitment. No state-tree proof (the contract looks up `commitments`), no ASP proof, no `depositSecret`. On-chain `RagequitProof.pubSignals` is `uint256[7]`: `[nullifierHash, commitment, keystoreRoot, ownerAddress, value, tokenId, label]`.

## Helpers

`NoteCommitment` (Poseidon chain), `KeystoreLeaf` (`Poseidon(ownerAddress, Poseidon(privateNullifyingKey), authDigest)`; viewing key not included), `BinaryMerkleRoot` (state, keystore and ASP membership), `ValueConservation`, circomlib `Num2Bits(128)` / `Num2Bits(160)`.

## Trusted setup

Keys at monorepo 1.0.1+ come from the `ppv2-ceremony` (0xbow-io/v2-ceremony), 2026-07-08 to 2026-07-14: phase 1 PSE Perpetual Powers of Tau `ppot_0080_18.ptau` (sha256 `9693220206afab749e3d88d4ab5fdf5d36120ea102e7e587ccea0e7a5208e711`); phase 2 500 contributions per circuit from 597 participants plus a beacon (RANDAO reveal of beacon slot 14767039, 2^10 iterations); transcript sha256 `9f8b09b42d9acaa05ccbb4662c3611d26c4725c9d4adfa91c686326ac58cb339`. 1.0.0 shipped single-contributor dev keys; after `RotateVerifiers.s.sol` runs on a chain, proofs from 1.0.0 keys stop verifying.

```bash
curl -O https://pse-trusted-setup-ppot.s3.eu-central-1.amazonaws.com/pot28_0080/ppot_0080_18.ptau
npx snarkjs zkey verify build/deposit/deposit.r1cs ppot_0080_18.ptau build/deposit/groth16_pkey.zkey
```

`groth16_pkey.zkey` sha256: deposit `e6fb5283c7b7511b0422a773d9f054925969e47e8ddf55a6b38b590c951a73a4`, ragequit `044abe871b1b79fecb6b4ca6128d08a142d7ce8665f439032953bae92f6ab076`, transact_2x2 `2083cba8cbeba5eb56756331fc01ce1849ebbec7bc64aaeb7a58a7417264f391`, transact_5x5 `7c70692fc7e41e7dec43159d18ca8aef73891f945e09019e4ebe5d7ea0673ed5` (all 27 are listed in `packages/circuits/CEREMONY.md`).

## Artifact layout

```text
{dir}/{circuit}/{circuit}_js/{circuit}.wasm
{dir}/{circuit}/groth16_pkey.zkey
{dir}/{circuit}/groth16_vkey.json
{dir}/{circuit}/groth16_verifier.sol
{dir}/{circuit}/{circuit}.r1cs
```

Committed under `packages/circuits/build/` via Git LFS (`git lfs pull --include='packages/circuits/build/**'`). Full set roughly a gigabyte; transact proving keys from under 20 MB to nearly 70 MB (transact_2x2 zkey 26.4 MB); deposit a few MB.

## Loaders (`ICircuitArtifacts`: `getWasm`, `getProvingKey`, `getVerificationKey`, each `(circuitName) => Promise<Uint8Array>`)

| Loader                  | Where           | Config                                                                                                                                            |
| ----------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LocalCircuitArtifacts` | Node            | builder `circuitArtifactsDir`                                                                                                                     |
| `IpfsCircuitArtifacts`  | browser or Node | `{ ipfsGatewayUrls, circuitManifest, httpClient }`; builder `circuitGatewayUrls` + `circuitManifest`; caches by CID, coalesces concurrent fetches |
| `FetchCircuitArtifacts` | browser         | sample-app class (`apps/sample-web/src/FetchCircuitArtifacts.ts`), not exported; `new FetchCircuitArtifacts(baseUrl)`, same layout over HTTP      |

`DEFAULT_CIRCUIT_MANIFEST` (1.0.1+) points at the ceremony bundle (IPFS root `QmWPCQmvkJMtFEyQ94MU2CFniH6u1sbq1AQYDjj4HFpWDX`); each entry is `{ wasm, wasmSha256?, provingKey, provingKeySha256?, verificationKey, verificationKeySha256? }`, for example deposit wasm `QmbFwUiZywpkCd9AYr3xiVJN2K99ma7raz5FvAS8A8j8DD`, proving key `QmRmMxXerqWixoVcsGzW8ighGLWv65ZMHVeuwYFURaHT78`, verification key `QmexBLo5WKqq7KZAkGKHwjpFANYU74GBniPcjtShuc2nAp`. `DEFAULT_IPFS_GATEWAY_URLS` is `["https://ipfs.io/ipfs"]`. Mismatched bytes raise `CircuitArtifactMultihashMismatch`. There is no silent default manifest; pass it explicitly, which ties proof validity to the SDK version.

```ts
const session = await PoolSessionBuilder.fromConfig({
  ...baseConfig,
  circuitGatewayUrls: [...DEFAULT_IPFS_GATEWAY_URLS],
  circuitManifest: DEFAULT_CIRCUIT_MANIFEST,
}).create();
```

Run witness preparation and proving off the main thread, one proof at a time; proofs take up to several seconds (docs elsewhere say tens of seconds for swap proofs). `PoolSessionBuilder` resolves artifacts even for read-only sessions.

## Circuit package commands

```bash
cd packages/circuits
pnpm test
pnpm lint
pnpm build
pnpm compile deposit
ALLOW_DEV_KEYS=1 pnpm run setup deposit
pnpm prove deposit
pnpm verify deposit
```

`pnpm build` only re-exports Solidity verifiers from the committed keys. Recompiling can renumber wires and invalidate the ceremony keys; dev keys must never be committed or deployed. Extra scripts: `test:constraints`, `test:benchmark`, `fuzz` (`deposit`, `ragequit`, `transact_2x2`), `generate:proof`, `generate:fixtures`.
