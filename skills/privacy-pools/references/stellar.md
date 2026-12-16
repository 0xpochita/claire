# Stellar (Soroban)

Source: monorepo commit `61fac03`: `packages/contracts-stellar/README.md`, `packages/contracts-stellar/scripts/deployments/testnet.json`, `packages/contracts-stellar/scripts/config/assets.testnet.json`, `packages/stellar-sdk/src/external.ts`, `packages/stellar-sdk/src/types/StellarPoolSessionBuilder.ts`, `packages/stellar-sdk/CHANGELOG.md`, `packages/core-sdk/src/constant/KeyDerivation.ts`, `packages/relayer/relayer/README.md`

docs.privacypools.com does not document Stellar. Everything here comes from the monorepo. The Stellar SDK is "Not published in this release" (1.0.0 / 1.0.1).

## Contracts

Vendored from `0xbow-io/ppv2-stellar` (`test/blend-testnet`, `60026bf`, 2026-08-25). Crates:

| Crate                                  | Role                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `pool`                                 | pool vault + entrypoint (deposit, `deposit_with_label`, transact, ragequit, roots, timestamps) |
| `keystore`                             | auth-policy keystore                                                                           |
| `asp-registry`                         | ASP roots + label registration                                                                 |
| `relay`                                | `relay`, `relay_batch`, `register_and_relay` (immutable, no `upgrade`)                         |
| `yield-adapter`, `yield-blend-adapter` | lending venue seam; Blend v2 adapter                                                           |
| `yield-token`                          | non-rebasing share wrapper                                                                     |
| `yield-router`                         | `deposit_exact_shares` / `withdraw_to_underlying`                                              |
| `soroban-v2-utils`, `types`            | Poseidon, Groth16, LeanIMT, shared types                                                       |

Local changes vs upstream: `transact` checks `note_data.len() > m` instead of `!= m`, so fewer note-data entries than outputs are accepted (as on EVM); non-canonical public signals (≥ BN254 `r`) rejected; ungated withdrawals rejected (`UngatedWithdrawal` (35) when `processor_gated = false` and `amount_out > 0`); fixed yield deposit auth (depositor must hold `max_underlying_in`).

Build and deploy (stable Rust with `wasm32v1-none`, `stellar` CLI ≥ 22.8, Docker for local):

```bash
stellar contract build
./scripts/local-stellar.sh start
node scripts/deploy/deploy-all.mts --network local --source ppv2-deployer
node scripts/deploy/verify-deployment.mts --network local
node scripts/deploy/deploy-yield.mts --network local --verify-only
```

## Testnet deployment (`scripts/deployments/testnet.json`, 2026-10-01)

| Item         | Value                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Deployer     | `GDMVB24ILKHREPV3OVYU4S2HA5XBHE6WFQKZVTWDEHNGRYDSEOLT3CDN`                                                                        |
| ASP registry | `CAA6VPZMMFVPEUQJ7SY2OEUDBIHFCCWWFGCLU6FZX2VW24DLRZH4I33A`                                                                        |
| Keystore     | `CCTOWMWZYU5CBST2S2M6ZLUEQ223ETB3BWAOE4XBIJXMQINJUGSDKGOG`                                                                        |
| Pool         | `CB6VCYD5Y3O67A3TUJLXP4EQFOHRHMJ7BUEPRDN7ES4SDNLQTQCYN6QL`                                                                        |
| Relay        | `CDH4KM5REQGEBXZJTPNLBG5GQ5XLCULGEZUT6RX6TI5LGR7GR4QI5QEY`                                                                        |
| Parameters   | `rootHistorySize` 64, `keystoreRootLiveness` 3600, `maxStateTreeSize` 4194304, `maxKeystoreTreeSize` 262144, 27 verification keys |

Assets (`assets.testnet.json`, vetting fee 100 bps each):

| Asset                | Contract                                                   | `minDepositAmount` | `maxRelayFee` |
| -------------------- | ---------------------------------------------------------- | ------------------ | ------------- |
| Native XLM           | native                                                     | 100000             | 1000000       |
| USDC (Blend testnet) | `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` | 100000             | 1000000       |
| wETH (Blend testnet) | `CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE` | 100                | 1000          |
| wBTC (Blend testnet) | `CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI` | 10                 | 30            |

Classic asset issuer: `GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56`. Relayer fee-receiver accounts need a trustline per classic asset (`scripts/ops/add-trustlines.mts`).

Yield modules (Blend pool `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`, share decimals 18, `initialFeeBps` 500, `decimalsOffset` 11):

| Underlying | Underlying contract                                        | Share token                                                | Router                                                     | Adapter                                                    |
| ---------- | ---------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------- |
| XLM        | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` | `CAFM26TZV45JXUWTVV2YPJQ6N75HVZBO2J4KWZ56X577IQT727LVS4JP` | `CBZNPQHCECLRRDW32FSVQO47X3RJKX7DIQ6CICRRZ3U4JU7ES7OKUSFV` | `CCSXKSMWL6JCYOW3KA2AZHRJJEYQ4RDP3E5P4HZHWXJ7RCJNBK73LQXR` |
| USDC       | `CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU` | `CCHWYPWYNSVFIBQXKMIDERRJZRXBCIQCYHFTPDTZAI3BKM7Z7IZEMA7O` | `CBYBOSTS75JJHXYWCFUEB57WL4EXECZDHUEHIP4YESS6JG5WXKA47NUT` | `CBBPHTSK7JEAB64OOJ3DW5RQ4AR45Z2MEMC545XHW7QQEATUQP2TX3U3` |
| wETH       | `CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE` | `CALNQSTUSOBQ5JIQIQE3WG7KY6QBATHGJUGAGMTGXND6VJHUMSWXU43L` | `CBCW2DIG23MSA3OZEXR24EVU66OPPAMAD56RHHQZHXEQS6RMA5LLEBRF` | `CD6WDOSZXENDFNM3UBSZ656UVUB7H5PDQBHO2VAWW6RIP3BBCLTL3NLU` |
| wBTC       | `CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI` | `CCMDP4NZWASUFHKFGWBJZEY36SXJV4BHALRST3ULUAATUK2YGX7NEGUB` | `CDWWQLGDGQYT2G2YCTPY6DK3Y2VNZ4WLVZZ7EBIY7AXNHMGDGSOAFQH4` | `CDOGAUT7X65XAKPMBLAMIQKAQUARWR5WIKWDHGH3D6WGZPBVVYMD4ZC4` |

A retired XLM module (router `CDSQ2IU5FXSJ3LJF5RXBKMKLDO345SIXFOU7ORHNFMAJF6WLX4BJUYPB`, retired 2026-10-02) is still listed in the file under `yieldRetired`.

## Stellar SDK (`@privacy-pools-v2/stellar-sdk`)

Re-exports core-sdk plus: `StellarPoolSessionBuilder`, `createStellarPoolSession`, `StellarPoolSession`, chain adapters (`StellarEntrypointChainAdapter`, `StellarPoolVaultChainAdapter`, `StellarKeystoreChainAdapter`, `createStellar*Interactor`), `StellarASPRegistryInteractor`, `StellarYieldTokenInteractor`, `StellarYieldRouterInteractor`, codecs, `SorobanRPCInteractor`, `createFreighterProvider`, `FreighterWalletInteractor`, `KeypairWalletInteractor`, `StellarCryptoService`, `StellarProofService`, `StellarRelayerInteractor`, `STELLAR_EMPTY_ADDRESS`, ScVal helpers (`u256ScVal`, `groth16ProofScVal`, `noteDataScVal`, ...), `buildKeyDerivationTransaction`, Stellar RPC and wallet errors.

`StellarPoolSessionBuilderConfig` fields: `chainId`, `ownerAddress`, `rpcUrl`, `receiptPollIntervalMs?`, `networkPassphrase`, `poolContractId`, `keystoreContractId`, `aspRegistryContractId`, `readSourcePublicKey?`, `deploymentLedger?`, `protocolKeys?`, `walletInteractor?` (`{ type: "keypair", secretKey }` or `{ type: "freighter", provider? }`), `ipfsGatewayUrl` (required), `aspPublicKey?`, `relayers?`, `yieldDeployments?`, `circuitArtifactsDir?`, `circuitGatewayUrls?`, `circuitManifest?`, `persistentStorage?`, `httpClientConfig?`, `logger?`, leaf cache seeds, and injectable services.

Key derivation constants for Stellar in core-sdk: `STELLAR_ROOT_SALT` `"PPV2_STELLAR"`, `STELLAR_ROOT_INFO` `"ROOT"`, `STELLAR_KEY_DERIVATION_DATA_KEY` `"pp:keyderiv:v1"`, `STELLAR_KEY_DERIVATION_SEQUENCE` `"0"`.

## Relayer

The relayer supports chain type `stellar` for `/v1/details/stellar...` and withdrawal quotes/relays, configured with `RPC_URL_STELLAR_<chainId>`, `SIGNER_SECRET_KEY_STELLAR_<chainId>`, `FEE_RECEIVER_ADDRESS_STELLAR_<chainId>`. No public Stellar relayer URL is documented.
