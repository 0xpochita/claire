# Relayer

Source: https://docs.privacypools.com/operations/relaying, https://docs.privacypools.com/operations/get-fee-quote, https://docs.privacypools.com/operations/submit-via-relayer, https://docs.privacypools.com/operations/self-relay, https://docs.privacypools.com/using/relayer-fees-and-exact-amounts, https://docs.privacypools.com/deployments/bnb, monorepo `packages/relayer/relayer` (`README.md`, `src/quote/quote.controller.ts`, `src/quote/evm/evm.schemas.ts`, `src/relay/relay.controller.ts`, `src/relay/evm/schemas.ts`, `src/details/details.schemas.ts`, `src/app.module.ts`, `src/main.ts`, `relayer.config.example.json`), `packages/evm-sdk/src/services/RelayerInteractor.ts`

## Role

A relayer submits your transfer or withdrawal, pays gas, and takes a fee in the asset being moved, so your wallet never appears on-chain and needs no native gas. It cannot steal or redirect funds (the proof binds destination, processor and fee data); it sees the asset, fee, public output, proof shape, encrypted payloads and request metadata such as IP; it can refuse or delay. Self-relay removes it but exposes your wallet as submitter.

Relay cycle: signed quote (expiry typically 60 to 90 seconds; relayer config default `quote_expiration_ms` 60000, minimum 10000), bind the processor from the relayer's configuration, prove, submit before expiry. On expiry, re-quote and rebuild the proof (`FeeCommitmentExpired` locally or a relayer rejection).

## Production endpoints

| Network                                     | Base URL                                                   | Signer EOA (`RelayerInfo.address`)           | Processor for transfer/withdraw (`processorAddress`)          |
| ------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------- |
| Ethereum (1), BNB Chain (56), Citrea (4114) | `https://relayer-v2-prod-149184580131.us-east1.run.app`    | `0x9e2f1B234953F46c6091636290E9035618EA3C07` | PrivacyPoolRelay `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461` |
| Sepolia (11155111)                          | `https://relayer-v2-staging-149184580131.us-east1.run.app` | `0x4Ba5fF376865b370790A56276C63e7984DCFf1f7` | PrivacyPoolRelay `0x762665Dc7aAeeA25DC1759AEBef1F61730497f6e` |

BNB Chain extra processors: RelaySwaps `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8` for swaps and reshields, PPRouter `0x9929Ad2Edc2E0B5D59C3f5b2910812D0c8b84E16` for ppUSDT yield withdrawals. Fee shape published 2026-09-22: fixed 21000 plus 10 bps on BNB and USDT, fixed component alone on ppUSDT. FDUSD is not listed by the relayer. The production relayer lists BNB Chain as `bsc`.

The relayer is the processor's operator, not the processor: `RelayerInfo.address` is the EOA that signs quotes and pays gas; `RelayerInfo.processorAddress` is the contract that calls `PoolVault.transact` and therefore the `msg.sender` the proof must bind.

## HTTP API

All routes are URI-versioned under `/v1` (NestJS `defaultVersion: "1"`). Swagger UI is served at `/api`. `:chainType` is `evm` (EVM) or `stellar` (details and withdrawal-style routes; Starknet DTOs also exist for transfer and send/receive quotes). Amounts are decimal strings; addresses `0x`-prefixed 20-byte hex.

Rate limits (`ThrottlerModule`): quote routes 20 requests per 60 s, relay routes 5 per 60 s. Quote routes have a hard deadline (`QUOTE_DEADLINE_MS`, default 8000) and return a retryable 503 on breach.

| Method | Path                                                    | Purpose                                                                                                                            |
| ------ | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/v1/ping`                                              | health                                                                                                                             |
| GET    | `/v1/details`                                           | all EVM chains                                                                                                                     |
| GET    | `/v1/details/:chainType`                                | every chain of one type (for example `/v1/details/stellar`)                                                                        |
| GET    | `/v1/details/:chainType/:chainId`                       | one chain (SDK `getChainDetails`)                                                                                                  |
| GET    | `/v1/details/:chainType/:chainId/:asset`                | one asset                                                                                                                          |
| POST   | `/v1/quote/:chainType/:chainId/transfer`                | quote an internal transfer                                                                                                         |
| POST   | `/v1/quote/:chainType/:chainId/send`                    | withdrawal quote where the fee is contained in the withdrawal amount                                                               |
| POST   | `/v1/quote/:chainType/:chainId/receive`                 | withdrawal quote where the fee is added on top (what the SDK's `getWithdrawalQuote` calls)                                         |
| POST   | `/v1/quote/:chainType/:chainId/batch`                   | one aggregate fee quote for a batch withdrawal                                                                                     |
| POST   | `/v1/quote/:chainType/:chainId/swap`                    | fee quote for withdraw + swap (also reshield)                                                                                      |
| POST   | `/v1/relay/:chainType/:chainId/transfer`                | relay a transfer                                                                                                                   |
| POST   | `/v1/relay/:chainType/:chainId/withdrawal`              | relay a withdrawal (`PrivacyPoolRelay.relay`, or `PPRouter.withdrawToUnderlying` when `processorAddress` is an allowlisted router) |
| POST   | `/v1/relay/:chainType/:chainId/register-and-withdrawal` | `PrivacyPoolRelay.registerAndRelay`                                                                                                |
| POST   | `/v1/relay/:chainType/:chainId/relay-and-announce`      | stealth withdrawal, `PrivacyPoolRelay.relayAndAnnounce`                                                                            |
| POST   | `/v1/relay/:chainType/:chainId/batch`                   | `PrivacyPoolRelay.relayBatch`                                                                                                      |
| POST   | `/v1/relay/:chainType/:chainId/relay-swap`              | `RelaySwaps.execute` / `executeUnwrapped`                                                                                          |

### `GET /v1/details/evm/:chainId` response (chain object)

| Field                                         | Type                                                                                     | Meaning                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `id`                                          | number                                                                                   | chain id                                                                  |
| `name`                                        | string                                                                                   | for example `mainnet`, `bsc`, `citrea`                                    |
| `type`                                        | enum                                                                                     | chain type                                                                |
| `contracts.entrypoint`, `contracts.poolVault` | address                                                                                  |                                                                           |
| `contracts.relay`                             | address                                                                                  | PrivacyPoolRelay, the `processorAddress` for plain relays                 |
| `contracts.relaySwaps`                        | address, optional                                                                        | absent when swaps are unsupported                                         |
| `swapsSupported`                              | boolean                                                                                  |                                                                           |
| `destinationCallsSupported`                   | boolean                                                                                  | whether a cross-chain reshield may end on this chain                      |
| `assets[]`                                    | `{ address, ticker, fixedFeeAmount, feeBPS? }`                                           | listed assets and fee parameters                                          |
| `relayerAddress`                              | address                                                                                  | signer, `RelayerInfo.address`                                             |
| `processors`                                  | address[]                                                                                | `allowed_processors` verbatim (the PPRouters)                             |
| `yield[]`                                     | `{ ppToken, underlying, router, zap, ppDecimals, underlyingDecimals, underlyingSymbol }` | derived on-chain at boot; `router` is the processor for yield withdrawals |
| `maxSwapValueWei`                             | decimal string                                                                           | per-chain native ceiling for B2 swap value                                |

`GET /v1/details` returns `{ version, chains: [...] }`. SDK helpers: `relayerInfoFromDetails({ url, name, status? }, details)`, `yieldDeploymentsFromDetails(details)`, `relaySwapsAddressFromDetails(details)`, `PoolSessionBuilder.withRelayerDetails(details)`.

### Quote requests and responses

Transfer quote request: `{ asset, commit }`.

Withdrawal quote request (`send` / `receive`): `{ asset, commit, amount, recipient?, extraGas? }` (`extraGas` default false; a committed quote needs a recipient).

Batch quote request: `{ asset, commit, recipient, amounts: string[] (1..MAX_BATCH), extraGas? }`.

Swap quote request: `{ asset, amount, outputToken, recipient, fallbackAddress?, minOutputAmount, extraGas?, swapCalldata?, swapTarget?, approvalAddress?, swapValue?, gasSwapMaxInput?, gasSwapCalldata?, dustRecipient, dustRescue?, commit }`. Committed swap quotes require `swapCalldata` and `swapTarget`; `swapValue > 0` requires `gasSwapCalldata` and `gasSwapMaxInput > 0`; `recipient` = zero address (reshield or cross-chain) forbids `extraGas` and nonzero `minOutputAmount`; `dustRescue` `{ destinationChainId, destinationChainType, tokenId, recipientIdentifier }` only with a zero recipient.

| Response   | Fields                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Transfer   | `txCost`, `gasPrice`, `feeAmount`, `processor`, `feeCommitment?`                                                                           |
| Withdrawal | `txCost`, `gasPrice`, `feeAmount`, `processor`, `amountSent`, `amountReceived`, `extraGasTxCost?`, `extraGasFundAmount?`, `feeCommitment?` |
| Batch      | `txCost`, `gasPrice`, `totalFee`, `maxRelayFee`, `feeCommitment?`                                                                          |
| Swap       | `txCost`, `gasPrice`, `feeAmount`, `feeCommitment?`                                                                                        |

`feeCommitment` is present only when `commit: true`.

| Signed commitment | Fields                                                                                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transfer          | `data`, `asset`, `expiration`, `feeAmount`, `signedRelayerCommitment`                                                                                 |
| Withdrawal        | `data`, `asset`, `expiration`, `feeAmount`, `recipient`, `amountSent`, `amountReceived`, `signedRelayerCommitment`                                    |
| Batch             | `data` (ABI-encoded `PayoutRouting[]`), `asset`, `expiration`, `totalFee`, `maxRelayFee`, `relayCost`, `feeBps`, `flatFee`, `signedRelayerCommitment` |
| Swap              | `data` (encoded `SwapRouting`), `asset`, `expiration`, `feeAmount`, `recipient`, `amountSent`, `signedRelayerCommitment`                              |

`data` for transfers and withdrawals is the ABI-encoded `PayoutRouting { recipient, feeRecipient, feeAmount, nativeGas }` that goes into `transactParams.data`. The docs say quote expiration is in milliseconds (`new Date(quote.feeCommitment.expiration)`); the DTO description for transfer/withdrawal commitments says "unix seconds" while the swap DTO says "unix ms". Treat the SDK's `assertFeeCommitmentLive(expirationMs)` as authoritative.

### Relay requests

Common body: `{ proof: { pi_a, pi_b, pi_c, publicSignals, protocol?, curve? }, inputNullifierNumber, outputCommitmentNumber, noteData: [{ hint, data }] }`. `publicSignals.length` must equal `inputNullifierNumber + outputCommitmentNumber + 6` (stateRoot, keystoreRoot, aspRoot, amountOut, tokenIdOut, context). The relayer reorders `pi_b` for the EVM verifier.

| Route                     | Extra fields                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| `transfer`                | `signedFeeCommitment` (transfer)                                                                      |
| `withdrawal`              | `signedFeeCommitment` (withdrawal), `processorAddress?`, `minUnderlyingOut?`                          |
| `register-and-withdrawal` | `signedFeeCommitment`, `registration { account, authDigest, nullifyingKeyHash, deadline, signature }` |
| `relay-and-announce`      | `signedFeeCommitment`, `announcement { schemeId, stealthAddress, ephemeralPubKey, metadata }`         |
| `batch`                   | `{ items: [common body] (1..MAX_BATCH), signedBatchFeeCommitment }`                                   |
| `relay-swap`              | `signedSwapCommitment`                                                                                |

Response: `{ txHash, error?, dustRescueWarning? }`. A request naming a `processorAddress` outside `allowed_processors` is rejected. Before signing, the relayer estimates gas and refuses with HTTP 400 when the estimate exceeds the priced gas times `relay_gas_cap_multiplier` (default 3; priced at 850k shielded transfer, 1.05M relay, 1.1M PPRouter yield withdraw, 1.75M RelaySwaps plus 450k unwrap plus 160k B2, 650k per relayBatch item).

## SDK client

```ts
const quote = await relayerInteractor.getTransferQuote(relayers[0], {
  asset: tokenId,
  commit: true,
});
const wquote = await relayerInteractor.getWithdrawalQuote(relayers[0], {
  asset: tokenId,
  amount: withdrawAmount,
  recipient: publicDestination,
  extraGas: false,
  commit: true,
});
console.log(BigInt(wquote.feeAmount), new Date(wquote.feeCommitment.expiration).toISOString());
```

Normal flows fetch quotes inside `prepareTransfer` / `prepareWithdraw`; each returns one relay option per configured relayer. `RelayerRejected` messages carry the HTTP status, status text and up to 500 characters of body. Cap retries on expiry.

## Fees

- Fee in the moved asset, capped on-chain by `Entrypoint.assets(asset).maxRelayFee` (0 means no cap) and by `amountOut`.
- Relayer-side fee: `flat_fee_amount` (default `21000`, in wei of native gas, converted to token units through a quoter) plus optional per-asset `fee_bps`. Batch item fee: `min(maxRelayFee, relayCost + (feeBps > 0 ? amountOut · feeBps / 10000 : flatFee))`.
- App wording: "Typically around 0.1%, plus a fixed part that covers gas". A relayed transfer reveals its fee on-chain as `amountOut`.
- `extraGas: true` lets the relayer send native gas to a withdrawal recipient; its cost is folded into the fee.

## Processor routing

| Operation                   | Bind as `processor`    | Routes                                                                                           | On-chain call                             |
| --------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| Transfer, withdraw          | PrivacyPoolRelay       | `quote/.../transfer` or `quote/.../receive`, then `relay/.../transfer` or `relay/.../withdrawal` | `relay`                                   |
| Register and withdraw       | PrivacyPoolRelay       | `relay/.../register-and-withdrawal`                                                              | `registerAndRelay`                        |
| Stealth withdraw            | PrivacyPoolRelay       | `relay/.../relay-and-announce`                                                                   | `relayAndAnnounce`                        |
| Batch withdraw              | PrivacyPoolRelay       | `quote/.../batch`, then `relay/.../batch`                                                        | `relayBatch`                              |
| Yield withdraw              | the wrapper's PPRouter | withdrawal routes with `processorAddress` = router                                               | `PPRouter.withdrawToUnderlying`           |
| Withdraw and swap, reshield | RelaySwaps             | `quote/.../swap`, then `relay/.../relay-swap`                                                    | `RelaySwaps.execute` / `executeUnwrapped` |

## Running a relayer

Config file `relayer.config.json` (override path with `CONFIG_PATH`). Per EVM chain: `id`, `name`, `rpc_url`, `entrypoint_contract`, `relay_contract`, `pool_vault_contract`, `relay_swaps_contract`, `destination_calls_supported`, `allowed_processors`, `fee_receiver_address`, `signer_private_key`, `flat_fee_amount` (default `21000`), `quote_expiration_ms` (default 60000, min 10000), `relay_gas_cap_multiplier` (default 3), `native_currency { name, symbol, decimals }`, `supported_assets[] { address, ticker, quoter, decimals, fee_bps?, underlying?, zap? }`. Quoters: `Curve`, `Cowswap`, `Uniswap`, `Native` (native sentinel and WETH-ticker assets), `Underlying` (ERC-4626 shares, priced as underlying times `previewRedeem(1 share)`), `Mock` (needs `ALLOW_MOCK_RATE_PROVIDER=true`). Uniswap V3 TWAP pools cover Citrea 4114, Citrea testnet 5115, Optimism 10 and BNB Smart Chain 56 (WBNB anchor; BSC USDT/USDC are 18-decimal).

Env overrides: `RPC_URL_EVM_<chainId>`, `SIGNER_PRIVATE_KEY_EVM_<chainId>`, `FEE_RECEIVER_ADDRESS_EVM_<chainId>` (Stellar: `RPC_URL_STELLAR_<chainId>`, `SIGNER_SECRET_KEY_STELLAR_<chainId>`, `FEE_RECEIVER_ADDRESS_STELLAR_<chainId>`), `MAX_SWAP_VALUE_WEI_EVM_<chainId>`, `RELAY_GAS_CAP_MULTIPLIER_EVM_<chainId>`, `DUST_RESCUE_RECIPIENT_ADDRESS_EVM_<chainId>`, `RPC_TIMEOUT_MS` (2500), `RPC_RETRY_COUNT` (1), `RPC_WRITE_TIMEOUT_MS` (10000), `QUOTE_DEADLINE_MS` (8000), `ASSET_CONFIG_TTL_MS` (60000), `CORS_ORIGIN`, `CORS_ORIGIN_PATTERN`, `CURVE_RATE_MAX_DEVIATION_BPS` (1000), `DISABLE_CURVE_HISTORIC_RATE_CHECK`, `RELAYER_ALERTS_PUBSUB_TOPIC`, `RELAYER_ALERTS_DISABLED`, `PORT` (3000). Without CORS config the relayer allows all origins; production must set an allowlist. Unit tests: `npx jest` in `packages/relayer/relayer/`.
