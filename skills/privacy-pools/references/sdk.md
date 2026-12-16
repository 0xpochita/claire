# SDK reference

Source: https://docs.privacypools.com/sdk/index, https://docs.privacypools.com/sdk/pool-session-builder, https://docs.privacypools.com/sdk/pool-session, https://docs.privacypools.com/sdk/note-manager, https://docs.privacypools.com/sdk/circuit-artifacts, https://docs.privacypools.com/sdk/crypto-services, https://docs.privacypools.com/sdk/types-reference, https://docs.privacypools.com/sdk/stealth, https://docs.privacypools.com/for-agents/api-surface-index, https://docs.privacypools.com/for-agents/api-surface-tables, https://docs.privacypools.com/for-agents/grep-cheatsheet, monorepo `packages/core-sdk`, `packages/evm-sdk` (commit `61fac03`), published `@0xbow/privacy-pools-v2-sdk@1.0.2` `dist/*.d.ts`

## Packages and entry points

| Name                                                                                             | What                                                                                               | Entry points                    |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------- |
| `@0xbow/privacy-pools-v2-sdk` (npm, 1.0.2 = repo `61fac03`; npm `latest` was 1.1.0 when checked) | built from `packages/evm-sdk` with `core-sdk` and `contracts` bundled                              | `.`, `./batch-fee`, `./stealth` |
| `@privacy-pools-v2/evm-sdk` (workspace, private)                                                 | EVM adapters, viem/LiFi services, `PoolSessionBuilder`, stealth module; re-exports all of core-sdk | `.`, `./stealth`                |
| `@privacy-pools-v2/core-sdk` (workspace, private)                                                | chain-agnostic protocol logic shared by evm-sdk and stellar-sdk                                    | `.`, `./batch-fee`              |
| `@privacy-pools-v2/sdk`                                                                          | name used throughout the docs (pinned at monorepo commit `d3bdb174`); not present at repo HEAD     | `.`, `./batch-fee`, `./stealth` |

The runtime surface of 1.0.2 has 435 names on `.`, 30 on `./stealth`, 3 on `./batch-fee`. The docs' generated tables (pin `d3bdb17`) counted 890 names with 531 runtime values. Runtime dependencies: viem 2.45.3, snarkjs 0.7.5, circomlibjs 0.1.7, `@noble/*`, zod 4, `@lifi/sdk` 4.

## PoolSessionBuilder

```ts
static create(config: PoolSessionSimpleConfig): Promise<PoolSession>
static fromConfig<Cfg extends PoolSessionBuilderConfig>(config: Cfg): PoolSessionBuilder<Cfg>
create(): Promise<PoolSession>
```

Single-use; validation runs in the instance `create()`. In 1.0.2 both `create` paths are typed to return the core `PoolSession`; the runtime object is an `EvmPoolSession` (which adds `yield`, `yields`, `yieldFor`). `UnsupportedChainId` when `deployment` is omitted and `DEPLOYMENTS[chainId]` is missing; `InvalidBuilderConfig` for everything else (first Zod issue as `path: message`, field/override conflicts, reused builder, missing ASP/keys/relayers, IPFS path without manifest, wallet account or chain mismatch).

### Config fields (`PoolSessionBuilderConfig`, SDK 1.0.2)

| Field                                                              | Type                                                                                           | Notes                                                                                                                                                                         |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chainId`                                                          | `number`                                                                                       | required                                                                                                                                                                      |
| `rpcUrl`                                                           | `string`                                                                                       | required                                                                                                                                                                      |
| `ownerAddress`                                                     | `Address`                                                                                      | required; the address that derived `protocolKeys`                                                                                                                             |
| `deployment`                                                       | `DeploymentAddresses`                                                                          | `{ poolAddress, entrypointAddress, keystoreAddress, aspRegistryAddress, relaySwapsAddress }`; default `DEPLOYMENTS[chainId]` (Sepolia only)                                   |
| `deploymentBlock`                                                  | `Hex`                                                                                          | earliest block to scan; omitted means block 0                                                                                                                                 |
| `protocolKeys`                                                     | `ProtocolKeys`                                                                                 | `{ privateNullifyingKey, privateRevocableKey, revocableKeyIndex, viewingPrivateKey, viewingPublicKey }`, 32-byte hex each except the index; not with `.withKeystoreManager()` |
| `aspUrl`                                                           | `string`                                                                                       | http(s); or `ipfsGatewayUrl`, or `.withAspDataProvider()`                                                                                                                     |
| `relayers`                                                         | `RelayerInfo[]`                                                                                | at least one; every `chainId` must equal the session `chainId`                                                                                                                |
| `circuitArtifactsDir`                                              | `string`                                                                                       | Node `LocalCircuitArtifacts`; exclusive with `circuitGatewayUrls`                                                                                                             |
| `circuitGatewayUrls`                                               | `string[]`                                                                                     | IPFS gateways, tried in order; needs `circuitManifest`                                                                                                                        |
| `circuitManifest`                                                  | `CircuitManifest`                                                                              | no silent default; pass `DEFAULT_CIRCUIT_MANIFEST` explicitly                                                                                                                 |
| `ipfsGatewayUrl`                                                   | `string`                                                                                       | switches the ASP data provider to IPFS                                                                                                                                        |
| `aspPublicKey`                                                     | `PublicKey`                                                                                    | fetched from the provider on first use when omitted                                                                                                                           |
| `persistentStorage`                                                | `{ type: "file", dirPath, filename? }` \| `{ type: "local", prefix? }` \| `{ type: "memory" }` | defaults: filename `privacy-pool-notes`, prefix `privacy-pool`; none means memory only                                                                                        |
| `walletInteractor`                                                 | `{ type: "viem", walletClient }` \| `{ type: "EIP1193", provider }`                            | required for execute paths                                                                                                                                                    |
| `httpClientConfig`, `logger`                                       |                                                                                                | shared services                                                                                                                                                               |
| `destinationChainId`, `destinationRpcUrl`, `destinationDeployment` |                                                                                                | cross-chain reshield; destination must differ from `chainId`                                                                                                                  |
| `sourceChain`                                                      | `{ chainId, rpcUrl, walletInteractor, relaySwapsAddress }`                                     | cross-chain swap-and-deposit; `chainId` must differ                                                                                                                           |
| `keystoreLeafCacheSeed`, `stateLeafCacheSeed`                      | `LeafCacheSeed`                                                                                | pre-warm leaf scans from `exportKeystoreLeafCache()` / `exportStateLeafCache()`                                                                                               |

`PoolSessionSimpleConfig` (for static `create`) requires `protocolKeys`, `relayers`, exactly one of `aspUrl` / `ipfsGatewayUrl`, and exactly one of `circuitArtifactsDir` / (`circuitGatewayUrls` + `circuitManifest`).

### Fluent overrides

`withCryptoService`, `withYieldDeployment`, `withYieldDeployments`, `withDestinationYieldDepositTargets`, `withRelayerDetails(details: RelayerChainDetails)`, `withSwapQuoteProvider`, `withSwapAndDepositQuoteProvider`, `withSwapExecutor`, `withHashService`, `withMerkleService`, `withHttpClient`, `withRpcInteractor`, `withEntrypointInteractor`, `withDestinationEntrypointInteractor`, `withKeystoreInteractor`, `withVaultInteractor`, `withAspRegistryInteractor`, `withAspDataProvider`, `withAspClient`, `withRelayerInteractor`, `withCircuitArtifacts`, `withCircuitCacheStore`, `withProofService`, `withWitnessPreparationService`, `withNoteComputationService`, `withNoteManager`, `withKeystoreManager`, `withStorageService`, `withEncryptedStorage`, `withWalletInteractor`, `withNoteStorageAdapter`, `withPaymentRequestStorageAdapter`, `withNoteDiscoveryService`, `withPaymentRequestService`. All return the builder.

Conflicts (type-level `ConflictError` and runtime `InvalidBuilderConfig`): `withKeystoreManager` vs `protocolKeys`; `withRelayerInteractor` vs `relayers`; `withCircuitArtifacts` vs `circuitArtifactsDir` / `circuitGatewayUrls`; `withAspDataProvider` vs `aspUrl` / `ipfsGatewayUrl`; `withAspClient` vs `aspPublicKey`; `with{Entrypoint,Keystore,Vault,AspRegistry}Interactor` vs `deployment`; `withStorageService` / `withEncryptedStorage` / `withNoteStorageAdapter` / `withPaymentRequestStorageAdapter` vs `persistentStorage`; `withWalletInteractor` vs `walletInteractor`.

## PoolSession methods (SDK 1.0.2)

Generic parameters default to EVM (`TTx = PreparedTransaction`, `TAddress = Address`, `TLog = TxLog`). All async except `getRevocableKeyIndex()` and `buildSetAuthPolicyTypedData()`.

```ts
readonly chainId: number
exportKeystoreLeafCache(): LeafCacheSeed | undefined
exportStateLeafCache(): LeafCacheSeed | undefined
prepareDeposit(params: DepositParams): Promise<PrepareDepositResult>
prepareDepositFor(params: DepositForParams): Promise<PrepareDepositResult>
deposit(params: DepositParams): Promise<TxReceipt>
executeDeposit(result: PrepareDepositResult): Promise<TxReceipt>
depositFor(params: DepositForParams): Promise<TxReceipt>
prepareColdStartTransfer(params: ColdStartTransferParams): Promise<PrepareTransferResult>
prepareTransfer(params: TransferParams): Promise<PrepareTransferResult>
relayTransfer(params: RelayTransferParams): Promise<TransferResult>
transfer(params: TransferParams): Promise<TransferResult>
executeTransfer(opts: ExecuteTransferParams): Promise<TransferResult>
generatePaymentRequest(params: GeneratePaymentRequestParams): Promise<PaymentRequest>
prepareFulfillPaymentRequest(params: FulfillPaymentRequestParams): Promise<PrepareTransferResult>
prepareWithdraw(params: WithdrawParams): Promise<PrepareWithdrawResult>
relayWithdraw(params: ExecuteWithdrawRelayerParams): Promise<TxReceipt>
prepareRegisterAndWithdrawRelay(params: ExecuteWithdrawRelayerParams, registration: PreparedRelayedRegistration): Promise<PrepareRegisterAndWithdrawResult>
registerAndWithdraw(params: ExecuteRegisterAndWithdrawRelayerParams): Promise<TxReceipt>
withdraw(params: WithdrawParams): Promise<TxReceipt>
executeWithdraw(result: PrepareWithdrawResult): Promise<TxReceipt>
prepareBatchWithdraw(params: BatchWithdrawSessionParams): Promise<PrepareBatchWithdrawResult>
relayBatchWithdraw(params: PrepareBatchWithdrawResult): Promise<TxReceipt>
selfSubmitBatchWithdraw(params: SelfSubmitBatchParams): Promise<TxReceipt>
prepareSelfSubmitBatch(params: SelfSubmitBatchParams): Promise<SelfSubmitBatchPrepareResult>
executeSelfSubmitBatch(prepared: SelfSubmitBatchPrepareResult): Promise<TxReceipt>
prepareSwapQuote(params: PrepareSwapQuoteParams): Promise<PreparedSwapQuote>
relayWithdrawAndSwap(params: ExecuteWithdrawAndSwapRelayerParams): Promise<TxReceipt>
estimateReshieldAmount(params: EstimateReshieldParams): Promise<ReshieldEstimate>
prepareReshieldQuote(params: PrepareReshieldQuoteParams): Promise<PreparedReshieldQuote>
relayReshield(params: ReshieldParams): Promise<TxReceipt>
estimateReshieldCrosschainAmount(params: EstimateReshieldCrosschainParams): Promise<ReshieldCrosschainEstimate>
prepareReshieldCrosschainQuote(params: PrepareReshieldCrosschainQuoteParams): Promise<PreparedReshieldCrosschainQuote>
relayReshieldCrosschain(params: ReshieldCrosschainParams): Promise<TxReceipt>
estimateReshieldTransferAmount(params: EstimateReshieldParams): Promise<ReshieldEstimate>
prepareReshieldTransferDeposit(params: PrepareReshieldTransferDepositParams): Promise<PrepareDepositResult>
prepareReshieldTransferQuote(params: PrepareReshieldQuoteParams): Promise<PreparedReshieldQuote>
relayReshieldTransfer(params: ReshieldTransferParams): Promise<TxReceipt>
estimateReshieldTransferCrosschainAmount(params: EstimateReshieldCrosschainParams): Promise<ReshieldCrosschainEstimate>
prepareReshieldTransferCrosschainDeposit(params: PrepareReshieldTransferCrosschainDepositParams): Promise<PrepareDepositResult>
prepareReshieldTransferCrosschainQuote(params: PrepareReshieldCrosschainQuoteParams): Promise<PreparedReshieldCrosschainQuote>
relayReshieldTransferCrosschain(params: ReshieldTransferCrosschainParams): Promise<TxReceipt>
getSwapStatus(params: SwapStatusRequest): Promise<SwapStatusResult>
prepareSwapAndDeposit(params: SwapAndDepositParams): Promise<PrepareSwapAndDepositResult>
executeSwapAndDeposit(result: PrepareSwapAndDepositResult): Promise<TxReceipt>
swapAndDeposit(params: SwapAndDepositParams): Promise<TxReceipt>
isKeystoreRegistered(): Promise<boolean>
prepareRegisterKeystore(options?: RegisterKeystoreOptions): Promise<RegisterKeystoreResult>
prepareRelayedRegistration(options: RelayedRegistrationOptions): Promise<PreparedRelayedRegistration>
buildSetAuthPolicyTypedData(deadline: Hex): SetAuthPolicyTypedData
registerKeystore(options?: RegisterKeystoreOptions): Promise<TxReceipt[]>
executeRegisterKeystore(result: RegisterKeystoreResult): Promise<TxReceipt[]>
getRevocableKeyIndex(): Hex
discoverRevocableKeyIndex(config: Omit<DeriveFromSignatureConfig, "revocableKeyIndex">, gapLimit?: number): Promise<Hex>
prepareRotateRevocableKey(config: RotateRevocableKeyConfig): Promise<RotateRevocableKeyResult>
executeRotateRevocableKey(result: RotateRevocableKeyResult): Promise<RotateRevocableKeyOutcome>
rotateRevocableKey(config: RotateRevocableKeyConfig): Promise<RotateRevocableKeyOutcome>
prepareRageQuit(params: RageQuitParams): Promise<PrepareRageQuitResult>
rageQuit(params: RageQuitParams): Promise<TxReceipt>
executeRageQuit(result: PrepareRageQuitResult): Promise<TxReceipt>
discoverNotes(params?: DiscoverNotesParams): Promise<Note[]>
purgePhantomNotes(params?: PurgePhantomNotesParams): Promise<Hash[]>
addNotes(params: AddNoteParams[]): Promise<void>
markNotesSpent(params: MarkNoteSpentParams[]): Promise<void>
markNotesExited(params: MarkNoteExitedParams[]): Promise<void>
exportAccount(): Promise<AccountExport>
importAccount(data: AccountExport): Promise<void>
exportAccountSealed(passphrase: string | Uint8Array): Promise<SealedEnvelope>
importAccountSealed(sealed: SealedEnvelope, passphrase: string | Uint8Array): Promise<void>
importReceivedNote(note: Note): Promise<void>
```

`EvmPoolSession` adds `get yield(): YieldSessions | undefined`, `get yields(): readonly YieldSessions[]`, `yieldFor(tokenAddress: Address): YieldSessions | undefined`. `YieldSessions = { chainId, deployment, deposit, withdraw, token, router }` (1.0.2 also exports `EvmPoolSessionYieldEarned` / `computeYieldEarned`).

Yield sub-sessions:

```ts
deposit.sharesForUnderlying(underlyingAmount: bigint): Promise<bigint>
deposit.sizeSharesForBudget(budget: bigint, headroomPpm?: bigint): Promise<BudgetSizedYieldDeposit>
deposit.prepareYieldDeposit(params: YieldDepositParams): Promise<PreparedYieldDeposit>
deposit.prepareYieldDepositFor(params: YieldDepositForParams): Promise<PreparedYieldDeposit>
withdraw.prepareYieldWithdraw(params: YieldWithdrawParams): Promise<PreparedYieldWithdraw>
withdraw.prepareYieldWithdrawRelay(params: YieldWithdrawRelayParams): Promise<PreparedYieldWithdrawRelay>
```

Per-method behaviour and errors are in [operations.md](operations.md).

## Core types (SDK 1.0.2)

```ts
type Hex = `0x${string}`;
type Address = Hex;
type Hash = Hex;
type Secret = Hex;
type PublicKey = Hex;

enum NoteStatus {
  INACTIVE = "INACTIVE",
  PENDING = "PENDING",
  ACTIVE = "ACTIVE",
  SPENT = "SPENT",
  EXIT_PENDING = "EXIT_PENDING",
  EXITED = "EXITED",
  REJECTED = "REJECTED",
}

interface PendingNote {
  noteAddressHash: Hash;
  commitment: Hash;
  value: Hex;
  tokenId: Address;
  label: Label;
  status: NoteStatus;
  ownerAddress: Address;
  noteSecret: Secret;
  isOwned: boolean;
  depositSecret?: Secret;
}
type Note = PendingNote & { createdAtBlock: Hex; spentAtBlock: Hex | null; txHash: Hash };

interface DepositParams {
  tokenId: Address;
  value: Hex;
}
interface PrepareDepositResult {
  pendingNote: PendingNote;
  depositTx: PreparedTransaction;
  approvalTxs: PreparedTransaction[];
  approvalTx: PreparedTransaction | null;
  noteSecret?: Hex;
}

interface PrepareTransactBase {
  inputCommitments: Hash[];
  amount: Hex;
  tokenId: Address;
  relayAddress?: Address;
  feeAmount?: Hex;
  processorAddress?: Address;
  nativeGas?: Hex;
  feeRecipient?: Address;
}
type RecipientDiscoveryData =
  | {
      evmAddress: Address;
      noteSecretsMap?: Map<Hash, Secret>;
      hint?: never;
      allowOutOfBandFallback?: boolean;
    }
  | { publicViewingKey: PublicKey; noteSecretsMap: Map<Hash, Secret>; hint?: Hex }
  | {
      publicViewingKey: PublicKey;
      noteAddressHashes: Hash[];
      hint?: Hex;
      noteSecretsMap?: never;
      evmAddress?: never;
    };
type TransferParams = PrepareTransactBase &
  (
    | { recipientDiscoveryData: RecipientDiscoveryData }
    | { recipientNoteAddressHashByLabel: Map<Label, Hash> }
    | { recipientNoteAddressHash: Hash[] }
  );
type ColdStartTransferParams = PrepareTransactBase & { recipientEvmAddress: Address };
interface PrepareTransferResult {
  executeOptions: ExecuteTransferParams;
  relayOptions: RelayTransferParams[];
}
type RelayTransferParams = PrepareTransactBase & {
  recipient: ResolvedTransferRecipient;
  recipientEvmAddress?: Address;
  selectedQuote: PrepareTransferRelayerQuotes;
};
interface TransferResult {
  txReceipt: TxReceipt;
  recipientNotes?: Note[];
  spentNullifiersConfirmed?: boolean;
}

type WithdrawParams = PrepareTransactBase & { recipientAddress: Address; extraGas?: boolean };
interface PrepareWithdrawResult {
  changePendingNotes: PendingNote[];
  transactTx: PreparedTransaction;
  spentNotes: Note[];
  spentNullifiers: Hex[];
  relayerOptions: ExecuteWithdrawRelayerParams[];
}
interface ExecuteWithdrawRelayerParams {
  inputCommitments: Hash[];
  amount: Hex;
  tokenId: Address;
  recipientAddress: Address;
  selectedQuote: PrepareWithdrawRelayerQuotes;
  extraGas?: boolean;
}

interface RageQuitParams {
  commitment: Hash;
  allowUnconfirmedExit?: boolean;
}
interface PrepareRageQuitResult {
  commitment: Hash;
  value: Hex;
  tokenId: Address;
  nullifierHash: Hash;
  recipientAddress: Address;
  ragequitTx: PreparedTransaction;
}

interface TxReceipt {
  status: boolean;
  blockNumber: Hex;
  txHash: Hex;
  logs: TxLog[];
}
interface RelayerInfo {
  url: string;
  name: string;
  chainId: number;
  chainType: string;
  status: "active" | "inactive";
  address: Address;
  processorAddress: Address;
}
interface DiscoverNotesParams {
  fromBlock?: Hex;
  contacts?: Contact[];
  stealthDepositCredentials?: unknown;
}
interface AccountExport extends NoteManagerExport {
  owner?: Address;
  chainId?: number;
  paymentRequests?: SerializedPaymentRequestRecord[];
}
interface RegisterKeystoreOptions {
  includeViewingKey?: boolean;
}
interface DeriveFromSignatureConfig {
  signature: Hex;
  signerAddress: Address;
  revocableKeyIndex: Hex;
  addressHash: Hex;
}
type DerivedKeyMaterial = DerivedKeys & { viewingPublicKey: Hex };
interface TransferQuoteParams {
  asset: Address;
  commit: boolean;
}
type WithdrawalQuoteParams = TransferQuoteParams & {
  recipient: Address;
  extraGas: boolean;
  amount: string;
};
```

Docs-era shapes that changed by 1.0.2: `PrepareDepositResult` was `{ pendingNote, callData, to, msgValue, approvalTx }`; `PrepareWithdrawResult` was `{ changePendingNotes, callData, to, spentNotes, relayerOptions }`; `PrepareRageQuitResult` had `callData`, `to`; `NoteStatus` had no `EXIT_PENDING`.

Payment request, keystore, batch, swap, reshield and yield types are documented field by field on https://docs.privacypools.com/sdk/types-reference (see also [operations.md](operations.md)): `PaymentRequest { paymentId, noteAddressHashes, amount, tokenId, tag, paymentPubKey }`, `GeneratePaymentRequestParams { amount, tokenId, slots? }` (default 5), `FulfillPaymentRequestParams { paymentRequest, inputCommitments, relayAddress?, feeAmount?, processorAddress? }`, `RegisterKeystoreResult { alreadyRegistered, keystoreCalldata, viewingKeyCalldata, nullifyingKeyHash, authDigest }`, `RotateRevocableKeyOutcome { receipt, oldAuthorizerDigest, newAuthorizerDigest, newRevocableKeyIndex }`, `BatchWithdrawSessionParams { tokenId, recipientAddress }`, `SelfSubmitBatchParams` adds `relayContractAddress`, `ComputeBatchItemFeeArgs { relayCost, feeBps, flatFee, amountOut, maxRelayFee }`, `YieldDeployment { ppRouter, nativeMode?, zap?, ppUSDC, ppUSDCDecimals, underlying, underlyingDecimals, underlyingSymbol, apyLabel? }`.

## Services and interactors

| Class                                              | Key members (1.0.2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CryptoService` (EVM)                              | `new CryptoService()`; `ecdh(privateKey, publicKey): Secret`; `encrypt(data, secret): Hex`; `decrypt(ciphertext, secret): Uint8Array`; `generateSecret(): Secret` (48 random bytes reduced to BN254 scalar, RFC 9380); `generateEphemeralKeyPair(): KeyPair`; `derivePaymentRequestKeyPair(viewingPrivateKey, ownerAddress, paymentId): KeyPair`; `deriveKeysFromSignature(config: DeriveFromSignatureConfig): DerivedKeyMaterial`                                                                          |
| `PoseidonHashService`                              | `static create(): Promise<PoseidonHashService>`; `hash(inputs: Hex[]): Hex`                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `KeystoreManager`                                  | `static fromSignature(config, { cryptoService })`; `getPrivateNullifyingKey()`, `getPrivateRevocableKey()`, `getRevocableKeyIndex()`, `getViewingKeyPair()`, `applyRotation(newIndex, newKey)`, `isRegistered(chainId)`, `markRegistered(chainId)`                                                                                                                                                                                                                                                          |
| `NoteComputationService`                           | `computeNoteAddressHash(ownerAddressField, noteSecret)`, `computePrecommitment(noteAddressHash, tokenIdField, value)`, `computeLabel(precommitment, depositSecret)`, `computeFullCommitment({ noteAddressHash, tokenId, value, label })`, `computeAuthDigest(privateRevocableKey)`, `computeNullifier(privateNullifyingKey, commitment)`, `computeLabelHash(label)`, `encodeNotePayload`, `decodeNotePayload`, `generateNoteData(payload, recipientViewingPubKey, hint?)`, payment-request payload variants |
| `RelayerInteractor`                                | `getRelayers()`, `getChainDetails(relayer)`, `getTransferQuote(relayer, params)`, `getWithdrawalQuote(relayer, params)`, `getBatchWithdrawalQuote`, `relayTransfer`, `relayWithdrawal`, `submitRelayedRegistration`, `relayRegisterAndWithdrawal`, `relayWithAnnounce(relayer, params)`, `getSwapQuote(relayer, params & { commit })`, `relaySwap`, `relayBatchWithdrawal`; all relay methods return `Promise<Hex>`                                                                                         |
| `PoolVaultInteractor`                              | `getCommitmentTimestamp`, `getNullifierTimestamp`, `isKnownRoot`, `getStateLeaves`, `getNoteEvents`, `getTransactedEvents`, `getDepositedEvents`, `getRagequitEvents`, `encodeRagequit`, `encodeTransact`, `submitTransaction`, `extractSpentNullifiers`, `getCurrentCursor`, `resolveTokenId`                                                                                                                                                                                                              |
| `KeystoreInteractor`                               | `getNullifyingKeyHash(account)`, `getViewingKey(account)`, `isKnownRoot`, `getKeystoreLeaves`, `getCurrentAuthorizerDigest`, `encodeSetAuthPolicy`, `encodeUpdateAuthPolicy`, `encodeSetViewingKey`, `buildRegistrationAuthorization`, `signRegistrationAuthorization`                                                                                                                                                                                                                                      |
| `EntrypointInteractor`                             | `getPoolVaultAddress`, `getASPRegistryAddress`, `getAssetConfig(asset)`, `getAllowance`, `encodeDeposit`, `encodeApprove`, `submitTransaction`                                                                                                                                                                                                                                                                                                                                                              |
| `ASPRegistryInteractor`                            | `getLatestASPRoot()`, `getLatestAssociationSetData(): { root, ipfsCID }`                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `HttpASPDataProvider` / `IpfsASPDataProvider`      | `getRoot`, `getLeaves`, `getLabelStatus`, `getASPPublicKey`, `getEventSnapshot`, `getNoteEvents(fromBlock?, toBlock?)`; HTTP adds `getYieldRateSeries`, `getYieldDepositFacts` (1.0.2)                                                                                                                                                                                                                                                                                                                      |
| `ASPClient`                                        | `getAssociationSetRoot`, `getAssociationSetLeaves`, `getMerkleProof(labelHash)`, `getLabelStatus(label)`, `getASPPublicKey`                                                                                                                                                                                                                                                                                                                                                                                 |
| `LocalCircuitArtifacts` / `IpfsCircuitArtifacts`   | `getWasm(name)`, `getProvingKey(name)`, `getVerificationKey(name)`; see [circuits.md](circuits.md)                                                                                                                                                                                                                                                                                                                                                                                                          |
| `ProofService`                                     | `proveDeposit`, `proveTransact(witness, n, m)`, `proveRagequit`, `verify*`, `loadCircuit`, `formatForChain(proofResult): EVMProof` (docs: `formatForEVM`)                                                                                                                                                                                                                                                                                                                                                   |
| `Groth16Prover`                                    | `fullProve(input, wasm, provingKey)`, `verify(vkey, publicSignals, proof)`                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `ViemRPCInteractor`                                | `static create(config, deps?)`; `readContract`, `getBlockNumber`, `getFinalizedBlockNumber`, `waitForTransactionReceipt`, `getLogs`, `getLogsPaginated`                                                                                                                                                                                                                                                                                                                                                     |
| `ViemWalletInteractor` / `EIP1193WalletInteractor` | `sendTransaction`, `signTypedData`, `getAccounts`, `getChainId`                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `LiFiSwapQuoteProvider`                            | `new LiFiSwapQuoteProvider(config, deps?)`; `getSwapQuote`, `getSwapAndDepositQuote`, `getSwapStatus`                                                                                                                                                                                                                                                                                                                                                                                                       |
| `NoteManager`                                      | `loadFromStorage`, `addNote`, `updateNoteStatus`, `getNotes(filters?)`, `getNote`, `getNoteLineage`, `getSyncCursor`, `setSyncCursor`, `flush`, `exportState`, `importState`                                                                                                                                                                                                                                                                                                                                |
| Storage                                            | `LocalStorageService`, `FileStorageService`, `InMemoryStorageService`, `EncryptedStorageService`, `NoteStorageAdapter`, `PaymentRequestStorageAdapter`, `InMemoryCacheStore`                                                                                                                                                                                                                                                                                                                                |
| EVM adapters (1.0.2)                               | `EvmEntrypointChainAdapter`, `EvmPoolVaultChainAdapter`, `EvmKeystoreChainAdapter`, `createEvm{Entrypoint,PoolVault,Keystore}Interactor`, `createEvmPoolSession`, `EvmContextHashService`, `EvmPayoutRoutingCodec`, `EvmPreparedTxVerifier`, `EvmRelayBatchCodec`, `EvmSwapChainAdapter`, `EvmYieldRouterCodec`, `EvmNoteDiscoveryService`, `PPRouterInteractor`, `PPYieldTokenInteractor`, `PPYieldTokenZapInteractor`                                                                                     |

## Runtime functions and constants (1.0.2, main entry)

Functions: `assertDecodedPayoutRoutingMatchesQuote`, `assertDepositEmbeddedInLiFiCalldata`, `assertFeeCommitmentLive`, `assertPointsEpochParams`, `assertYieldDepositMatches`, `bigintToHex`, `buildSetAuthPolicyTypedData`, `bytesToBigIntBE`, `canonicalTokenAddress`, `clampToCurve25519`, `cliffOverlap`, `cohortBpsAt`, `computeBatchFees`, `computeBatchItemFee`, `computePoints`, `computeYieldEarned`, `createEvmEntrypointInteractor`, `createEvmKeystoreInteractor`, `createEvmPoolSession`, `createEvmPoolVaultInteractor`, `decodeNoteData`, `decodeStargateDestBudget`, `defaultMaxUnderlyingIn`, `encodeNoteData`, `epochParamsFromRateLeaves`, `getYieldDeployment`, `hasErrorAmounts`, `inferVettingFeeBps`, `isLiFiExecutor`, `isLiFiExecutorCall`, `isPpUsdcSymbol`, `isSameToken`, `isYieldToken`, `liveEpochParams`, `makeRelayerAddressSchemas`, `makeRelayerChainDetailsSchemas`, `notePointsForEpoch`, `noteTimestamp`, `parseCID`, `planApprovals`, `ppmHeadroom`, `prepareYieldSwapDeposit`, `relaySwapsAddressFromDetails`, `relayerCapsFromDetails`, `relayerInfoFromDetails`, `selectNotesForFullWithdraw`, `settleRelayerQuotes`, `settleTransferRelayerQuotes`, `settleWithdrawRelayerQuotes`, `sleep`, `toYieldDeploymentConfig`, `toYieldSwapDepositTarget`, `verifyBytesAgainstCID`, `yieldDeploymentsFromDetails`, `yieldDepositFundingToken`, `yieldDepositTargetFor`, `yieldEarnedEventsFromSnapshot`, `yieldSwapDepositTargetFor`, and `utils` (`encodeASPCipherText`, `decodeASPCipherText`).

Useful signatures: `relayerInfoFromDetails(relayer: { url; name; status? }, details: RelayerChainDetails): RelayerInfo`; `yieldDeploymentsFromDetails(details): YieldDeployment[]`; `relaySwapsAddressFromDetails(details): Address | undefined`; `decodeNoteData(dataHex): { ephemeralPubKey; encryptedPayload }`; `encodeNoteData(ephemeralPubKey, encryptedPayload): Hex`; `selectNotesForFullWithdraw(args): BatchWithdrawGroup[]`; `assertFeeCommitmentLive(expirationMs: number): void`.

Constants: `APP_IDENTIFIER` (`"TODO-privacy-pools-v2"`), `ROOT_DERIVATION_INFO`, `AUTH_TYPE_DIRECT_KEY`, `BN254_SCALAR_MODULUS`, `COMMITMENT_LEAF_TAG`, `KEYSTORE_MAX_DEPTH` (18), `STATE_MAX_DEPTH` (22), `ASSOCIATION_SET_MAX_DEPTH` (18), `MIN_INPUTS`/`MAX_INPUTS` (1/5), `MIN_OUTPUTS`/`MAX_OUTPUTS` (1/5), `MAX_BATCH` (10), `NATIVE_ASSET_ADDRESS` (`0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE`), `EMPTY_ADDRESS`, `EMPTY_NOTE_DATA`, `DEPLOYMENTS`, `SEPOLIA_CHAIN_ID`, `DEFAULT_CIRCUIT_MANIFEST`, `DEFAULT_IPFS_GATEWAY_URLS` (`["https://ipfs.io/ipfs"]`), `DEFAULT_REQUEST_EXPIRY_MS`, `SDK_FEATURES` (`{ allowUnconfirmedExit: true, provisionalExitStatus: true }`), `DEPOSIT_RATE_HEADROOM_PPM` (1n), `CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM` (500n), `WITHDRAW_SLIPPAGE_BPS` (100n), `ZAP_SUPPLY_BUFFER_UNITS` (2n), `YIELD_DEPLOYMENTS` (empty), `LOCAL_FORK_YIELD_DEPLOYMENT`, ABIs (`ENTRYPOINT_DEPOSIT_ABI`, `PAYOUT_ROUTING_ABI`, `PAYOUT_ROUTING_ARRAY_ABI`, `RELAY_SWAP_ROUTING_ABI`, `PP_RELAY_BATCH_ABI`, `PP_ROUTER_*_ABI`, `PP_YIELD_TOKEN_*_ABI`, `LIFI_EXECUTOR_SCREENING_ABI`), Zod schemas (`AddressSchema`, `HexSchema`, `RelayerInfoSchema`, `RelayerChainDetailsSchema`, `NoteDataSchema`, `PendingNoteSchema`, `WithdrawalRelayParamsSchema`, ...), Stellar constants (`STELLAR_ROOT_SALT`, ...).

`./batch-fee`: `computeBatchFees(args: ComputeBatchFeesArgs): bigint[]`, `computeBatchItemFee(args: ComputeBatchItemFeeArgs): bigint`, `MAX_BATCH`.

## Stealth subpath (`@0xbow/privacy-pools-v2-sdk/stealth`)

Runtime exports: `CANONICAL_ANNOUNCER_ADDRESS` (`0x55649e01b5df198d18d95b5cc5051630cfd45564`), `ERC5564_ANNOUNCE_ABI`, `SCHEME_CANONICAL` (`0x0001`), `SCHEME_FLUIDKEY` (`0xfffe`), `VIEW_TAG_BYTES` (1), `assertCanonicalAnnouncer`, `assertNever`, `buildAnnounceCall`, `composeWithdrawalBundle`, `computeViewTag`, `decodeStealthDepositPayload`, `deriveStealthAddress`, `deriveStealthPrivateKey`, `deriveStealthSharedSecret`, `encodeStealthDepositPayload`, `encodeViewTagAsMetadata`, `generateEphemeralKeyPair`, `prepareStealthWithdrawal`, `recoverStealthSharedSecret`, `resolveRecipient`, `scanAnnouncement`, `scanDepositNoteData`, `toStealthAnnouncementFields`, `verifyAnnouncementBindsToWithdrawal`, errors `StealthAddressError`, `StealthAddressDeriveError`, `StealthAddressUnsupportedSchemeError`, `StealthAddressSchemeMismatchError`, `StealthAddressAnnouncementError`, `StealthAddressScanIntegrityError`.

```ts
resolveRecipient(identifier: RecipientIdentifier): MetaAddress
generateEphemeralKeyPair(scheme: SchemeId): EphemeralKeyPair
deriveStealthAddress(metaAddress: MetaAddress, ephemeral: EphemeralKeyPair, schemeId: SchemeId): StealthDerivation
buildAnnounceCall(announcement: Announcement, announcer: EvmAddress): EvmCall
composeWithdrawalBundle(withdrawCall: DeclaredWithdrawCall, announcement: Announcement, announcer: EvmAddress): StealthWithdrawalBundle
prepareStealthWithdrawal(request: StealthWithdrawalRequest): Promise<StealthWithdrawalBundle>
toStealthAnnouncementFields(derivation: StealthDerivation): StealthAnnouncementFields
scanAnnouncement(announcement: Announcement, credentials: ScanCredentials): EvmAddress | null
deriveStealthPrivateKey(announcement: Announcement, credentials: DerivePrivCredentials): Scalar32
verifyAnnouncementBindsToWithdrawal(announcement, withdrawalLog: WithdrawalLogEvent): boolean
scanDepositNoteData(data: Hex, credentials: ScanCredentials): DepositStealthMatch | null
encodeStealthDepositPayload(payload: StealthDepositPayload): Hex
decodeStealthDepositPayload(data: Hex): StealthDepositPayload
```

`RecipientIdentifier = { kind: "raw"; spendingPubKey } | { kind: "canonical"; spendingPubKey; viewingPubKey }` (65-byte uncompressed for raw; two 33-byte compressed keys for canonical).

## Errors

The docs (pin `d3bdb17`) say only seven error classes are runtime exports (`InvalidBuilderConfig`, `UnsupportedChainId`, `InvalidAddNoteParams`, `InvalidMarkNoteSpentParams`, `InvalidMarkNoteExitedParams`, `NoteCommitmentNotMined`, `PoolSessionNoteManagerBaseError`) and tell you to branch on `error.name`. In 1.0.2 the core-sdk changelog says "A test now fails if any error class under `src/errors/` is not a runtime export", and the runtime list includes `RelayerRejected`, `FeeCommitmentExpired`, `RecipientViewingKeyUnregistered`, `WitnessPreparationFailed` and the other families. Branching on `error.name` works on both.

Families (base: classes defined in the same `src/errors/*.ts` file): `HTTPClientBaseError`: `HTTPRequestFailed`, `HTTPResponseError` (`status`, `statusText`, `body`). `RelayerInteractorBaseError`: `InvalidRelayerConfig`, `RelayerRequestFailed`, `RelayerRejected` (message carries HTTP status and up to 500 chars of body), `FeeCommitmentExpired`. `NoteManagerBaseError`: `NoteNotFoundError`, `InvalidStatusTransitionError`, `NoteConflictError`, `InvalidNoteError`, `InvalidLineageError`. `PoolSessionBuilderBaseError`: `InvalidBuilderConfig`, `UnsupportedChainId`. `ProofServiceBaseError`: `ProofGenerationFailed`, `ProofVerificationFailed`, `CircuitArtifactLoadFailed`, `CircuitArtifactMultihashMismatch`, `CircuitNotAvailable`, `InvalidTransactDimensions`, `InvalidWitness`, `InvalidProof`. `ContractInteractorBaseError`: `ContractCallError`, `InvalidInteractorAddress`, `InvalidAddressArgument`, `InvalidHashArgument`, `InvalidContractResult`, `WalletNotAvailable`. `PoolSessionTransactBaseError`: `InvalidTransactParams`, `TransactNoteNotActive`, `InsufficientTransactValue`, `InsufficientChangeValueForFee`, `RecipientViewingKeyUnregistered`, `AssetNotSupported`, `DepositBelowMinimum`, `RelayFeeExceedsMax`, `SwapQuoteMismatch`, `DepositTargetMismatch`, `DestinationChainNotSupported`, `DestinationDepositTargetMismatch`, `DestinationDepositUnaffordable` (`affordableNoteValue`), `DustRescueRecipientConflict`, `CrossChainReshieldNotImplemented`. `PoolSessionDepositBaseError`: `InvalidDepositParams`, `AssetNotEnabled`, `BelowMinimumAmount`, `AllowanceCheckFailed`, `DepositWitnessFailed`, `DepositProofFailed`, `DepositRecipientViewingKeyUnregistered`. `PoolSessionRagequitBaseError`: `InvalidRageQuitParams`, `RagequitNoteAlreadyExitedError`, `RagequitAddresslessNoteError`. `PoolSessionKeystoreBaseError`: `RegistrationCheckFailed`, `RegistrationDeadlineInPast`, `KeystoreAlreadyRegistered`, `KeystoreNotRegistered`, `CurrentLeafNotFound`, `RotationKeyMismatch`, `RevocableKeyIndexNotFound`. `BatchWithdrawBaseError`: `EmptyBatchSelection`, `BatchTooLarge`, `AssetNotRelayable`, `InfeasibleBatchFee`, `BatchRoutingMismatch`, `BatchRoutingInvalid`. `SwapQuoteProviderBaseError`: `SwapQuoteFailed`, `SwapStatusFailed` (`retryable`), `UnallowedLiFiAddress`, `RelaySwapsLayoutMismatch`, `LiFiDepositCalldataNotFound`, `LiFiDepositTargetNotFound`, `LiFiRecipientNotFound`. `PoolSessionSwapDepositBaseError`: `InvalidSwapAndDepositParams`, `SwapAndDepositQuoteFailed`. `YieldSessionBaseError`: `InvalidYieldAmount`, `UnexpectedDepositCalldata`, `UnexpectedWithdrawCalldata`, `InvalidYieldAddress`, `DuplicateYieldDeployment`. `PoolSessionNoteDiscoveryBaseError`: `NoteDiscoveryScanFailed`, `StateInvariantViolation`. 1.0.2 additions include `NativeDestinationDepositUnsupported`, `NativeSwapDepositUnavailable`, `SwapRouteUnavailable`, `SwapValueExceedsRelayerCap`, `DestinationCallsUnsupported`, `YieldTargetNotConfigured`, `WalletChainMismatch`, `UnreadableStorageFile`, Points errors. Troubleshooting is in [troubleshooting.md](troubleshooting.md).

## Lifecycle notes

- Build one session per wallet and chain; keep it in memory. Poseidon init is async; the NoteManager loads from storage on build.
- Builder resolves circuit artifacts during `create()` even for read-only sessions.
- `exportAccount()` includes every `noteSecret` (keys excluded); treat it as wallet data.
