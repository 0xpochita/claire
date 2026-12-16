# Deployments

Source: https://docs.privacypools.com/deployments/bnb, https://docs.privacypools.com/deployments/index, https://docs.privacypools.com/deployments/mainnet, https://docs.privacypools.com/deployments/citrea, https://docs.privacypools.com/deployments/sepolia, https://docs.privacypools.com/concepts/stealth-addresses, monorepo `packages/evm-sdk/src/constant/deployments.ts`, `packages/contracts/script/registries/ChainDeploymentRegistry.sol`, `sepolia-deployment-v9.md`, `packages/contracts-stellar/scripts/deployments/testnet.json` (commit `61fac03`, 2026-10-20)

All addresses below are copied verbatim. Docs values were "read live from chain and from the production ASP and relayer on 2026-09-22". Always re-read `Entrypoint.assets(asset)` and the relayer's `GET /v1/details` at runtime instead of hard-coding fees, processors or yield routers.

Compatibility rule from every chain page: SDK, circuits, deployed verifiers, and deployment addresses must all match. Mixing sets produces invalid proofs.

## Overview

| Network          | chainId  | Status           | Assets                     | Swaps            | Yield                 | ASP root                        |
| ---------------- | -------- | ---------------- | -------------------------- | ---------------- | --------------------- | ------------------------------- |
| BNB Chain        | 56       | production       | BNB, FDUSD, ppUSDT         | yes (RelaySwaps) | ppUSDT                | published                       |
| Ethereum mainnet | 1        | production       | ETH, ppUSDC, ppUSDT, ppETH | yes              | ppUSDC, ppUSDT, ppETH | published                       |
| Citrea mainnet   | 4114     | production       | cBTC only                  | no               | none                  | none published as of 2026-09-22 |
| Sepolia          | 11155111 | development (V9) | ETH, USDC, USDT            | no               | none                  | dev ASP                         |

The three production chains were deployed deterministically on 2026-09-01, so their core addresses are identical. They are served by one production ASP (`https://api-v2.0xbow.io`) and one multi-chain production relayer. The SDK's default `DEPLOYMENTS` table carries Sepolia only, so production chains need `config.deployment` passed explicitly. The monorepo's `ChainDeploymentRegistry` does not record the production addresses (its mainnet entry reverts with `ChainDeploymentRegistry: mainnet not deployed yet`); the 0xbow frontend pins them in `config/prod-deployments.ts`.

## BNB Chain (chainId 56)

Production deployment served by the production ASP and relayer. Core contracts went live on 2026-09-01 (Keystore at block 119401440; the ASP indexes the pool from block 119614738). Core addresses are identical to Ethereum mainnet and Citrea.

### Contract addresses

| Contract           | Address                                                                                                                         | Notes                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| PoolVault          | `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`                                                                                    | UUPS proxy; implementation `0x5f89cd5c3610c2ad870b1b33126d209fecdb69c7`                                             |
| Entrypoint         | `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`                                                                                    |                                                                                                                     |
| Keystore           | `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71`                                                                                    |                                                                                                                     |
| ASPRegistry        | `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0`                                                                                    |                                                                                                                     |
| AccessRouter       | `0x40a6bC296D87f71Ab31Ca3Bfb50513441fBD5160`                                                                                    |                                                                                                                     |
| PrivacyPoolRelay   | `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461`                                                                                    | full relay (`MAX_BATCH()` 10, canonical `ANNOUNCER()`): batch, stealth and register-and-relay withdrawals available |
| RelaySwaps         | `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8`                                                                                    | owner `0x0967755AfA2016866D12EefB820705026842dCe8`; `approvedZapList()` holds the ppUSDT zap                        |
| Deposit verifier   | `0x49Ab3f48Ff9fa603EE81E5f28eB4214798E29862`                                                                                    |                                                                                                                     |
| Ragequit verifier  | `0x687059Fc9C2488f333e06aa72CBea7E4b1D05B57`                                                                                    |                                                                                                                     |
| Transact verifiers | `transact_1x1` `0x1C838Ca4BB05838907E99A3e328e14d87a6859c1` through `transact_5x5` `0x20D183F61B7a0A0c502d136149a827C811750272` | full 5x5 grid registered, same verifier addresses as mainnet                                                        |

### Parameters

Identical to mainnet: `rootHistorySize` 16, `maxStateTreeSize` 2^22, `keystoreRootLiveness` 1200 seconds, `maxKeystoreTreeSize` 2^18. Not paused at the time of writing.

### How each path resolves

- Pass the addresses above as `config.deployment` (the SDK's default table carries Sepolia only), point `aspUrl` at the production ASP.
- Take relayer, processor, and yield addresses from the production relayer's `/v1/details`, which lists this chain as `bsc`.
- The public BNB Chain RPC (`bsc-dataseed.binance.org`) serves calls but not `eth_getLogs` at any range, so note discovery on this chain needs an archive-capable provider; the 0xbow frontend treats an Alchemy key as effectively required here.
- SDK 1.0.2 `DeploymentAddresses` also has a `relaySwapsAddress` field (typed as required); on BNB Chain use the RelaySwaps address above.

### Tokens (read 2026-09-22)

The vetting fee is 0 bps on every enabled asset. Stablecoins on BNB Chain have 18 decimals.

| Asset                    | Address                                      | Status                                                                                                                                           | `minAmount` | `maxRelayFee` |
| ------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ------------- |
| Native BNB (placeholder) | `0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee` | enabled                                                                                                                                          | 0.02 BNB    | 2 BNB         |
| ppUSDT (yield share)     | `0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2` | enabled                                                                                                                                          | 10 shares   | 1200 shares   |
| FDUSD                    | `0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409` | enabled on the Entrypoint but not listed by the production relayer: can be deposited and self-relayed, not quoted or relayed through the relayer | 10 FDUSD    | 1200 FDUSD    |
| USDT                     | `0x55d398326f99059fF775485246999027B3197955` | not enabled as a plain pool asset; enters as ppUSDT through PPRouter; the relayer lists it as a swap input and output                            |             |               |

### Yield deployment

ppUSDT share `0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2` over Aave v3 aBnbUSDT `0xa9251ca9DE909CB71783723713B21E4233fbf1B1`, router `0x9929Ad2Edc2E0B5D59C3f5b2910812D0c8b84E16` (ERC-20 mode), zap `0xc0FBB5D5936a6f089C1B30Ff0Fd0BEAd27b9F766`, underlying USDT (18 decimals), `feeBps` 2000. The router is the relayer's only `allowed_processors` entry on this chain.

### ASP

| Field                   | Value                                                                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Base URL                | `https://api-v2.0xbow.io`                                                                                                                 |
| ASP public key (X25519) | `0x3f651e2321b9b78c3690064b025b610942cbf755e28d44726378cf853cfd8f34`, served at `/public-key` (same production key as mainnet and Citrea) |
| Attestation state       | association-set root published (`latestASPRoot()` and `latestIPFSCID()` both answer), attested notes are spendable                        |

### Relayer configuration (published 2026-09-22)

| Field                                   | Value                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| Base URL                                | `https://relayer-v2-prod-149184580131.us-east1.run.app`                                   |
| Relayer signer EOA                      | `0x9e2f1B234953F46c6091636290E9035618EA3C07`                                              |
| Processor for transfers and withdrawals | PrivacyPoolRelay `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461`                             |
| Processor for swaps and reshields       | RelaySwaps `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8` (`swapsSupported: true`)          |
| Processor for yield withdrawals         | PPRouter `0x9929Ad2Edc2E0B5D59C3f5b2910812D0c8b84E16`                                     |
| Fee shape                               | fixed component of 21000 plus 10 bps on BNB and USDT; the fixed component alone on ppUSDT |

### Governance

Roles live on the AccessRouter above; read its `RoleGranted` and `RoleRevoked` events from block 119401440 for current holders. Not recorded in the monorepo's `ChainDeploymentRegistry`.

### BNB Chain session config

```ts
const BNB_DEPLOYMENT = {
  poolAddress: "0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed",
  entrypointAddress: "0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3",
  keystoreAddress: "0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71",
  aspRegistryAddress: "0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0",
  relaySwapsAddress: "0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8",
} as const;

const BNB_RELAYER = {
  url: "https://relayer-v2-prod-149184580131.us-east1.run.app",
  name: "0xbow",
  chainId: 56,
  chainType: "evm",
  status: "active",
  address: "0x9e2f1B234953F46c6091636290E9035618EA3C07",
  processorAddress: "0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461",
} as const;
```

## Ethereum mainnet (chainId 1)

Core contracts went live on 2026-09-01 (Keystore at block 25884228; the ASP indexes the pool from block 25893288).

| Contract           | Address                                                                                                                               | Notes                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PoolVault          | `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`                                                                                          | UUPS proxy; implementation `0x5f89cd5c3610c2ad870b1b33126d209fecdb69c7`                                                                                          |
| Entrypoint         | `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`                                                                                          |                                                                                                                                                                  |
| Keystore           | `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71`                                                                                          |                                                                                                                                                                  |
| ASPRegistry        | `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0`                                                                                          |                                                                                                                                                                  |
| AccessRouter       | `0x40a6bC296D87f71Ab31Ca3Bfb50513441fBD5160`                                                                                          |                                                                                                                                                                  |
| PrivacyPoolRelay   | `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461`                                                                                          | `MAX_BATCH()` 10, canonical ERC-5564 `ANNOUNCER()`: `relayBatch`, `relayAndAnnounce`, `registerAndRelay` available                                               |
| RelaySwaps         | `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8`                                                                                          | owner `0x0967755AfA2016866D12EefB820705026842dCe8`; `approvedZapList()` holds the three yield zaps, so yield-share notes can be spent through `executeUnwrapped` |
| Deposit verifier   | `0x49Ab3f48Ff9fa603EE81E5f28eB4214798E29862`                                                                                          |                                                                                                                                                                  |
| Ragequit verifier  | `0x687059Fc9C2488f333e06aa72CBea7E4b1D05B57`                                                                                          |                                                                                                                                                                  |
| Transact verifiers | `transact_1x1` at `0x1C838Ca4BB05838907E99A3e328e14d87a6859c1` through `transact_5x5` at `0x20D183F61B7a0A0c502d136149a827C811750272` | `(6,6)` unregistered; read any cell with `PoolVault.verifiers(keccak256(abi.encode(n, m)))`                                                                      |

Parameters: `rootHistorySize` 16 (bounds `MAX_BATCH` at 10), `maxStateTreeSize` 4,194,304 (2^22), `keystoreRootLiveness` 1200 seconds (superseded keystore root valid for twenty minutes), `maxKeystoreTreeSize` 262,144 (2^18). Not paused at the time of writing.

Tokens (read 2026-09-22, vetting fee 0 bps on every enabled asset):

| Asset                    | Address                                                                                                                                  | Status                                                                                                                        | `minAmount`  | `maxRelayFee`                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------ |
| Native ETH (placeholder) | `0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee`                                                                                             | enabled                                                                                                                       | 0.004 ETH    | 0.5 ETH                              |
| ppUSDC (yield share)     | `0xC246aFb23482fF9596E9cee5f1f678eFe0EB1ad6`                                                                                             | enabled                                                                                                                       | 10 shares    | 1200 shares (18-decimal share units) |
| ppUSDT (yield share)     | `0xA4cF419558Ef36CC6FfB666195684dC963910426`                                                                                             | enabled                                                                                                                       | 10 shares    | 1200 shares                          |
| ppETH (yield share)      | `0x66051920D25af4E3596A8a46309F4D045F9D83B7`                                                                                             | enabled                                                                                                                       | 0.004 shares | 0.5 shares                           |
| USDC, USDT, WETH         | `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48`, `0xdAC17F958D2ee523a2206206994597C13D831ec7`, `0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2` | not enabled (`enabled: false`); enter only as yield shares through PPRouter; listed by the relayer as swap inputs and outputs |              |                                      |

Yield deployments (all three wrappers charge `feeBps` 2000 and share admin `0x12Dbd6335d7f529F8922420Ba9c15c9E7A324c92`; the routers are the relayer's `allowed_processors`):

| Share                                               | Wrapped aToken                                        | Router                                                                           | Zap                                          | Underlying        |
| --------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------- | ----------------- |
| ppUSDC `0xC246aFb23482fF9596E9cee5f1f678eFe0EB1ad6` | aEthUSDC `0x98C23E9d8f34FEFb1B7BD6a91B7FF122F4e16F5c` | `0xe76E793d776c1e207aD7a7fa7C57d27420d85110` (ERC-20 mode)                       | `0x9Ea986BcDF6784D85B518b15bEEE1E65b585817B` | USDC, 6 decimals  |
| ppUSDT `0xA4cF419558Ef36CC6FfB666195684dC963910426` | aEthUSDT `0x23878914EFE38d27C4D67Ab83ed1b93A74D4086a` | `0x13a0b86bac3e0C29bd64fED7BCD2EE84f371f41C` (ERC-20 mode)                       | `0xDC3D922df81FC7B7f58229431ED91acB0482f3A5` | USDT, 6 decimals  |
| ppETH `0x66051920D25af4E3596A8a46309F4D045F9D83B7`  | aEthWETH `0x4d5F47FA6A74757f35C14fD3a6Ef8E3C9BC514E8` | `0x77613D670BB9fD48A9898D0eac8ebf21B566F960` (native mode, `NATIVE_MODE()` true) | `0x33c1eEf370bBb447414156CFc4fDABD434776EAf` | WETH, 18 decimals |

The ppUSDC and ppUSDT routers are the earlier ERC-20-only build without `NATIVE_MODE()`; all three serve `withdrawToUnderlying` with the same ABI.

ASP: base URL `https://api-v2.0xbow.io`, public key `0x3f651e2321b9b78c3690064b025b610942cbf755e28d44726378cf853cfd8f34` (differs from the dev ASP key on Sepolia; encrypting a label to the wrong one makes the deposit unattestable). Root published.

Relayer: base URL `https://relayer-v2-prod-149184580131.us-east1.run.app` (`/v1/details` lists chains 1, 4114, and 56), signer EOA `0x9e2f1B234953F46c6091636290E9035618EA3C07`, transfer/withdraw processor PrivacyPoolRelay `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461`, swap/reshield processor RelaySwaps `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8` (`swapsSupported: true`), yield processors the three PPRouters (published as `processors` and `yield[]`). Fee shape: fixed component of 21000 wei-equivalent per asset with no BPS component on this chain.

Governance: read AccessRouter `RoleGranted` / `RoleRevoked` from block 25884228.

## Citrea mainnet (chainId 4114)

Core contracts went live on 2026-09-01 (the ASP indexes the pool from block 12093842). Native coin cBTC (18 decimals).

| Contract           | Address                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| PoolVault          | `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed` (UUPS proxy; implementation `0x5f89cd5c3610c2ad870b1b33126d209fecdb69c7`)                  |
| Entrypoint         | `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`                                                                                            |
| Keystore           | `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71`                                                                                            |
| ASPRegistry        | `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0`                                                                                            |
| AccessRouter       | `0x40a6bC296D87f71Ab31Ca3Bfb50513441fBD5160`                                                                                            |
| PrivacyPoolRelay   | `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461` (full relay)                                                                               |
| RelaySwaps         | not deployed (relayer reports `swapsSupported: false`; Citrea is not a LiFi network, so withdraw-and-swap and reshield are unavailable) |
| Deposit verifier   | `0x49Ab3f48Ff9fa603EE81E5f28eB4214798E29862`                                                                                            |
| Ragequit verifier  | `0x687059Fc9C2488f333e06aa72CBea7E4b1D05B57`                                                                                            |
| Transact verifiers | `transact_1x1` `0x1C838Ca4BB05838907E99A3e328e14d87a6859c1` through `transact_5x5` `0x20D183F61B7a0A0c502d136149a827C811750272`         |

- RPC `https://rpc.mainnet.citrea.xyz` (public; Citrea is not an Alchemy network). Keep `eth_getLogs` ranges at 1000 blocks or fewer. Explorer `https://explorer.mainnet.citrea.xyz`.
- `/v1/details` lists this chain as `citrea` with no `relaySwaps`, no `processors`, and no `yield`.
- Native cBTC `0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee`: enabled, `minAmount` 0.0001 cBTC, vetting fee 0 bps, `maxRelayFee` 0.015 cBTC. The only depositable asset.
- USDT.e `0x9f3096Bac87e7F03DC09b0B416eB0DF837304dc4`, USDC.e `0xE045e6c36cF77FAA2CfB54466D71A3aEF7bbE839`, ctUSD `0x8D82c4E3c936C7B5724A382a9c5a4E6Eb7aB6d5D` (6 decimals each): listed by the relayer but not enabled on the Entrypoint; deposits revert with `Entrypoint_AssetNotEnabled`.
- No yield deployments.
- ASP `https://api-v2.0xbow.io`, same production key. No association-set root published as of 2026-09-22: `ASPRegistry.latestASPRoot()` reverts `ASPRegistry_EmptyAssociationSet`, every `transact` reverts until the first root is posted; ragequit works regardless.
- Relayer: same base URL and signer; processor PrivacyPoolRelay; fixed component of 21000 plus 10 bps on every listed asset.
- Governance: read AccessRouter events from block 12093842.

## Sepolia testnet (chainId 11155111), V9

The canonical development environment. The 0xbow frontend, the SDK's default `DEPLOYMENTS` table, and the on-chain registry all resolve to this V9 set (configured independently; confirm they agree).

| Contract                | Address                                                                                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PoolVault (proxy)       | `0x09b94d3127019298757A6ceeB7911922085f7C01`                                                                                                                                 |
| Entrypoint (proxy)      | `0xEB3e3961008952348445513e418ad6F43C23ca9a`                                                                                                                                 |
| Keystore (proxy)        | `0x6d264aCb9C3A7A3105c29470AfE2F5F1EC203C73`                                                                                                                                 |
| ASPRegistry (proxy)     | `0x35D29EFDCf067599ab4A53cf40229477f0b1cA9c`                                                                                                                                 |
| AccessRouter            | `0xfe61D9D43418e23e2Add1069D1A8CcA4fd3906A2`                                                                                                                                 |
| PrivacyPoolRelay        | `0x762665Dc7aAeeA25DC1759AEBef1F61730497f6e` (V9 relay, deployed 2026-05-27; exposes `relay()` only, no `relayBatch`, `relayAndAnnounce`, `registerAndRelay`, `MAX_BATCH()`) |
| Canon Guard Safe        | `0xD9BaFC442C00bAd122802b38498c8a39CBA1697e`                                                                                                                                 |
| Deployer                | `0xaD9Ac10E4c9cc4F32AC2c19B6b0A2451688D3C39`                                                                                                                                 |
| PoseidonT3 / PoseidonT4 | `0x3333333C0A88F9BE4fd23ed0536F9B6c427e3B93` / `0x4443338EF595F44e0121df4C21102677B142ECF0`                                                                                  |
| RagequitGroth16Verifier | `0x03b81c5620a5a736cc7084337bd0ebe272ff6f0a`                                                                                                                                 |
| DepositGroth16Verifier  | `0x6b780f56aa1007abd19980cef5b8a68a74f34d06`                                                                                                                                 |

Deploy blocks `10932354` to `10932483`; pinned block `SEPOLIA_V9_DEPLOYMENT_BLOCK` `10932483`. Implementations: ASPRegistry `0x3e98ed1a80d16a92d42314809b5e11a612fb98d2`, Keystore `0x2aa77fa12ec391df772157e223f6b1d9862c20ad`, PoolVault `0x94515c7469eb8be37a5188f6ebe327bf8a9753a8`, Entrypoint `0x6370b20d1afdde4a6681f43a3124e863279c4454`. The 25 Sepolia transact verifiers are listed in `sepolia-deployment-v9.md` at the monorepo root.

| Field              | Value                                                                                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tokens             | Native ETH `0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee`, USDC `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`, USDT `0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0`        |
| ASP base URL       | `https://api-dev.0xbow.io`                                                                                                                                           |
| ASP public key     | `0x18656ba6d7862cb11d995afe20bf8761edee05ec28aa29bfbcf31ebd19dede71`                                                                                                 |
| Relayer base URL   | `https://relayer-v2-staging-149184580131.us-east1.run.app`                                                                                                           |
| Relayer endpoints  | transfers `/v1/quote/evm/11155111/transfer`, `/v1/relay/evm/11155111/transfer`; withdrawals `/v1/quote/evm/11155111/receive` and `/v1/relay/evm/11155111/withdrawal` |
| Relayer signer EOA | `0x4Ba5fF376865b370790A56276C63e7984DCFf1f7`                                                                                                                         |
| Processor          | PrivacyPoolRelay `0x762665Dc7aAeeA25DC1759AEBef1F61730497f6e` (bound for both transfers and withdrawals)                                                             |

No yield router or RelaySwaps is registered for Sepolia (the SDK's `DEPLOYMENTS[11155111].relaySwapsAddress` is the zero address with a TODO). The frontend resolves the entrypoint at runtime from the ASP `/global/public/entrypoints` feed by matching `poolVault`. Faucets: any community Sepolia ETH faucet; Circle faucet for USDC.

## Monorepo staging entries (not production)

`ChainDeploymentRegistry.sol` also records EOA-governed staging deployments with no Canon Guard Safe. They are not documented on docs.privacypools.com.

| Chain                       | AccessRouter                                 | ASPRegistry                                  | Entrypoint                                   | Keystore                                     | PoolVault                                    | Relay                                        | Deployer                                     |
| --------------------------- | -------------------------------------------- | -------------------------------------------- | -------------------------------------------- | -------------------------------------------- | -------------------------------------------- | -------------------------------------------- | -------------------------------------------- |
| Arbitrum 42161 (2026-07-10) | `0x2409a0bE47272C036B0deebCadc3683C3411E258` | `0x75A93132393a6956A1F354176c0aab6917ec05cf` | `0xa845D793C0D01ba8803A49a3d17c749Fef781D51` | `0x813eb92c6217e0447601f6463A2A83304108f1fD` | `0xFf11c6d8e4176f0987FEf10cC904A5D3eeDCbB51` | `0xE9D64494021257849F96F8F00e59D42B67EF22C2` | `0xcF38221886f36522dA520669ACc24E32cE5E4f2c` |
| Base 8453 (2026-08-12)      | `0x5F14bF01171E74024D8196b8ffe00cec8098064A` | `0x554996AEe52b284F1a695C77009D67a468ee9130` | `0xe7fd6c857639E3a7cCf3Cd765B5816Cfc95C0890` | `0x249661AA9929F02b19dCa2fb04430Bad3655E893` | `0xE10c77548c31356805597Fc2c8430aB5b6Dfb56A` | `0x6996F478DF754Dc65bB437dc2df4272AFD647dB2` | `0xa60748B7E7BBdE1D97b5c258f1b317E748E6FccF` |

## Chain-independent addresses

| Item                              | Address                                                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Native asset placeholder          | `0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee` (contract constant `NATIVE_ASSET` `0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE`)                 |
| ERC-5564 Announcer singleton      | `0x55649E01B5Df198D18D95b5cc5051630cfD45564` (same address on every supporting chain; the SDK refuses any other)                             |
| PoseidonT3 / PoseidonT4 libraries | `0x3333333C0A88F9BE4fd23ed0536F9B6c427e3B93` / `0x4443338EF595F44e0121df4C21102677B142ECF0` (linked via `--libraries` in the deploy scripts) |

## Verifier rotation caveat

The monorepo changelog for 1.0.1 (2026-10-20) says the Groth16 keys of all 27 circuits were replaced by trusted-setup ceremony keys and adds `RotateVerifiers.s.sol` "to point live PoolVaults at verifiers built from the new keys. Proofs made with the 1.0.0 keys stop verifying on a chain once it is rotated." The verifier addresses above were read on 2026-09-22 and may change after rotation. Read `PoolVault.depositVerifier()`, `ragequitVerifier()` and `verifiers(bytes32)` live, and keep the SDK's `DEFAULT_CIRCUIT_MANIFEST` (or your artifacts) on the same key set.

## Stellar

Stellar testnet contract ids (Soroban) are in [stellar.md](stellar.md).
