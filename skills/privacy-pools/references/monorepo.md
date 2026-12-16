# Monorepo

Source: https://github.com/0xbow-io/privacy-pools-v2-monorepo (shallow clone of commit `61fac03acd1fc306164ddc234f7fac4147d04493`, 2026-10-20): `README.md`, `CHANGELOG.md`, `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `packages/*/package.json`, `packages/*/README.md`, `apps/sample/package.json`, `.github/workflows/`, `docs/tech-design/`; https://docs.privacypools.com/dev-guide/local-setup, https://docs.privacypools.com/dev-guide/testing, https://docs.privacypools.com/for-agents/grep-cheatsheet

The docs call this repo `v2-monorepo` and reference `packages/sdk`; at the commit above the SDK lives in `packages/core-sdk` + `packages/evm-sdk` (+ `packages/stellar-sdk`). Root `README.md` still shows the old three-package tree.

## Tooling

pnpm 10.27.0 (`packageManager`), Node >= 18 (workspace tsconfig preset `@tsconfig/node22`), Turborepo 2, TypeScript 5.9, Foundry, Circom 2.1.9 + Circomkit, git-lfs (circuit artifacts), Rust (`circomspect`, Soroban). Releases: 1.0.0 (2026-10-19), 1.0.1 (ceremony keys), 1.0.2 (core-sdk/evm-sdk error export fix).

```bash
pnpm install
pnpm build
pnpm test
pnpm typecheck
pnpm lint
pnpm format
pnpm clean
pnpm build:relayer-deps
```

## Packages

| Path                         | Name                                                                                                                                                        | Version | Purpose                                                                                  | Key commands                                                                                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/contracts`         | `@privacy-pools-v2/contracts`                                                                                                                               | 1.0.1   | Solidity core (Foundry)                                                                  | `build`, `test`, `test:unit`, `test:integration`, `test:integration:sepolia`, `test:invariant:ci`, `coverage`, `lint`, `deploy:sepolia`, `deploy:mainnet` |
| `packages/circuits`          | `@privacy-pools-v2/circuits`                                                                                                                                | 1.0.1   | Circom circuits, ceremony keys in `build/`                                               | `test`, `lint`, `build`, `compile`, `setup` (needs `ALLOW_DEV_KEYS=1`), `prove`, `verify`, `fuzz`                                                         |
| `packages/core-sdk`          | `@privacy-pools-v2/core-sdk`                                                                                                                                | 1.0.2   | chain-agnostic SDK; exports `.`, `./batch-fee`                                           | `build` (tsup), `test` (typecheck + vitest), `typecheck`, `lint`                                                                                          |
| `packages/evm-sdk`           | `@privacy-pools-v2/evm-sdk`                                                                                                                                 | 1.0.2   | EVM SDK, published as `@0xbow/privacy-pools-v2-sdk`; exports `.`, `./stealth`            | `build`, `test`, `test:e2e` (`EVM_E2E=1`), `typecheck`                                                                                                    |
| `packages/stellar-sdk`       | `@privacy-pools-v2/stellar-sdk`                                                                                                                             | 1.0.1   | Stellar SDK (not published)                                                              | `build`, `test`, `test:e2e` (`STELLAR_E2E=1`)                                                                                                             |
| `packages/contracts-stellar` | Soroban Cargo workspace                                                                                                                                     | 0.1.0   | vendored Soroban contracts                                                               | `stellar contract build`                                                                                                                                  |
| `packages/swaps`             | `@privacy-pools-v2/swaps`                                                                                                                                   | 1.0.1   | RelaySwaps contract (`contracts/src/RelaySwaps.sol`, `IRelaySwaps.sol`) and swap tooling | `test`, `test:unit`                                                                                                                                       |
| `packages/relayer/relayer`   | NestJS relayer                                                                                                                                              |         | HTTP relayer (see [relayer.md](relayer.md))                                              | `npx jest`                                                                                                                                                |
| `packages/relayer/*`         | `alert-dispatcher` (0.0.2), `dust-rescue-service`, `dust-rescue-prover`, `funder` (Rust 0.1.0), `e2e`, `perf`, `smoke`, `mockedContracts`, `alert-fixtures` |         | relayer services and tests                                                               |                                                                                                                                                           |
| `packages/mock-asp`          | `@privacy-pools-v2/mock-asp`                                                                                                                                | 1.0.1   | local ASP for tests; `start:evm`, `start:stellar`                                        |                                                                                                                                                           |
| `packages/e2e-suite`         | `@privacy-pools-v2/e2e-suite`                                                                                                                               | 1.0.1   | shared e2e harness                                                                       |                                                                                                                                                           |
| `apps/sample`                | `@privacy-pools-v2/sample`                                                                                                                                  |         | Node reference integration (`check:*` scripts)                                           |                                                                                                                                                           |
| `apps/sample-web`            | `@privacy-pools-v2/sample-web`                                                                                                                              |         | Vite browser sample, `FetchCircuitArtifacts`                                             | `dev`, `build`                                                                                                                                            |

## Sample app scripts (`apps/sample`)

`sample:createKeys`, `sample:aspListener`, `sample:computeAspRoot`, `sample:noteManagerPersistence`, `check:registerKeystore`, `check:rotateRevocableKey`, `check:discoverRevocableKeyIndex`, `check:deposit`, `check:depositForColdStart`, `check:depositForEVMPublish`, `check:depositForPublicKeyPublish`, `check:transferToEVMAddress`, `check:transferWithPublicViewingKey`, `check:transferBlind`, `check:coldTransfer`, `check:generatePaymentRequest`, `check:fulfillPaymentRequest`, `check:paymentRequestStorage`, `check:withdraw`, `check:partialWithdraw`, `check:selfSubmitWithdraw`, `check:ragequit`, `check:discoverNotes`, `check:refreshLocalAccount`, `check:noteDiscoveryStorage`, `check:poolSessionBuilder`, `check:addNoteExternalBroadcast`, `check:waitForActiveNotes`, `check:scenario`, `test:integration` (copy `tests/integration/.env.example`). `src/builder/poolSessionBuilder.ts` shows both `PoolSessionBuilder.create(config)` and `fromConfig(...).withRpcInteractor(...).withHashService(...).create()`; `src/keystore/secretDerivationPayload.ts` holds the EIP-712 payload builder.

## Tests

- SDK unit tests: vitest in each SDK package (`pnpm test` runs typecheck then vitest).
- SDK/sample end-to-end against Sepolia: `apps/sample` `pnpm test:integration` (manual `workflow_dispatch` in CI; needs RPC, funded key, postman-role key).
- Contracts: `forge test`; unit contracts named `Unit*`, integration `*Integration` (real proofs over FFI), invariants; Sepolia fork tests with `SEPOLIA_DEPLOYMENT_TESTS=true`.
- Circuits: mocha via circomkit (300 s timeout).
- Relayer: jest; relayer e2e workflow on PRs.

## CI workflows (`.github/workflows`)

`ci-circuits.yml`, `ci-contracts.yml`, `ci-core-sdk.yml`, `ci-evm-sdk.yml`, `ci-stellar-sdk.yml`, `ci-swaps.yml`, `relayer-ci.yml`, `relayer-e2e.yml`, `integration-tests.yml`, `license-check.yml`, pre-release workflows `core-sdk-pre-release.yml`, `evm-sdk-pre-release.yml` (packs a tarball with core-sdk and contracts bundled plus a circuit-artifacts tarball as a GitHub pre-release), `stellar-sdk-pre-release.yml`, and deploy workflows for the relayer, alert dispatcher and dust-rescue service.

## Where to look

| Need                   | Path                                                                                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SDK public surface     | `packages/evm-sdk/src/external.ts`, `packages/core-sdk/src/external.ts`                                                                                                                             |
| Builder                | `packages/evm-sdk/src/services/poolSessions/PoolSessionBuilder.ts`, `packages/evm-sdk/src/types/PoolSessionBuilder.ts`, `packages/evm-sdk/src/schemas/PoolSessionBuilder.ts`                        |
| Session interfaces     | `packages/core-sdk/src/interfaces/IPoolSession*.ts`                                                                                                                                                 |
| Types, schemas, errors | `packages/core-sdk/src/types/`, `src/schemas/`, `src/errors/`                                                                                                                                       |
| Constants              | `packages/core-sdk/src/constant/` (`KeyDerivation.ts`, `CircuitArtifacts.ts`, `NoteManager.ts`, `BatchWithdraw.ts`, `Yield.ts`), `packages/evm-sdk/src/constant/deployments.ts`                     |
| Stealth                | `packages/evm-sdk/src/stealth/`                                                                                                                                                                     |
| Contracts              | `packages/contracts/src/contracts/`, `src/interfaces/`, `src/libraries/ProofLibV2.sol`, `script/registries/ChainDeploymentRegistry.sol`                                                             |
| RelaySwaps             | `packages/swaps/contracts/src/RelaySwaps.sol`                                                                                                                                                       |
| Circuits               | `packages/circuits/circuits/templates/`, `circuits.json`, `CEREMONY.md`                                                                                                                             |
| Relayer routes         | `packages/relayer/relayer/src/quote/quote.controller.ts`, `src/relay/relay.controller.ts`, `src/details/`                                                                                           |
| Design docs            | `docs/tech-design/` (`overview.md`, `user-flows.md`, `key-architectural-concepts.md`, `circuits/`, `contracts/`, `core-sdk/`, `evm-sdk/`, `stellar-sdk/`, `relayer/`, `mock-asp/`, `future-ideas/`) |
| Deployment notes       | `sepolia-deployment-v6.md` to `sepolia-deployment-v9.md` at the root                                                                                                                                |

## Licensing

Core contracts (`packages/contracts`, `packages/contracts-stellar`, `packages/swaps`): BUSL-1.1; production use permitted only to interact with deployments 0xbow operates or authorized in writing; converts to GPL-2.0-or-later on the Change Date. Circuits and relayer: GPL-3.0-or-later. SDKs and tooling: MIT.
