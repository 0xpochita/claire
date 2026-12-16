# Operations

Source: https://docs.privacypools.com/operations/deposit, /operations/transfer, /operations/withdraw, /operations/batch-withdraw, /operations/stealth-withdraw, /operations/withdraw-and-swap, /operations/reshield, /operations/swap-and-deposit, /operations/yield-deposit, /operations/yield-withdraw, /operations/ragequit, /operations/self-relay, /operations/accounts-and-keys, /operations/derive-keys, /operations/register-viewing-key, /operations/check-registration, /operations/rotate-revocable-key, /operations/manage-notes, /operations/discover-notes, /operations/import-note, /operations/export-note, /operations/list-notes, /operations/verify-spent, /operations/payment-requests, /operations/create-payment-request, /operations/discover-by-paymentid, /operations/encrypt-to-pubkey, /operations/receipts-and-viewing-keys, /operations/generate-receipt, /operations/verify-receipt, /operations/share-single-note-secret, /operations/disclose-viewing-key, /recipes/otc-swap, /recipes/payment-request, /recipes/payroll-cycle, /recipes/receipt-export-and-audit, /using/*

All amounts passed to the SDK (`value`, `amount`, `feeAmount`) are `0x`-prefixed hex strings, not bigint. Relayer quote money fields come back as decimal strings. Yield sizing helpers use bigint. Snippets assume `session` from [sdk.md](sdk.md) and `NATIVE_ETH = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"` (use the same placeholder for BNB or cBTC).

## Deposit

Entrypoint takes the vetting fee, forwards to `PoolVault.deposit`, which inserts the commitment and emits `Deposited` and `Note`; in the same transaction the Entrypoint calls `ASPRegistry.registerLabel(aspCiphertext)` (`LabelRegistered`). The note is `PENDING` until the ASP root includes its label.

```ts
await session.deposit({ tokenId: NATIVE_ETH, value: "0x2386f26fc10000" });
await session.deposit({ tokenId: "0x1c7d4b196cb0c7b01d743fbc6116a902379c7238", value: "0x4c4b40" });
await session.discoverNotes();
```

- ERC-20: `deposit()` checks allowance and first submits `approve(Entrypoint, value + vettingFee)` when short.
- `deposit()` returns a `TxReceipt`; the owned note is persisted as `PENDING` immediately. Use `prepareDeposit` + `executeDeposit` to get `pendingNote` before submitting.
- Limits come from `Entrypoint.assets(asset)` = `AssetConfig{ enabled, minAmount, vettingFeeBPS, maxRelayFee }`. No max deposit.
- The depositor's wallet is public and linked to the deposit until a later spend.
- `depositFor` / `prepareDepositFor` deposit for another recipient (blind `noteAddressHash` or `discoveryData`); `DepositRecipientViewingKeyUnregistered` when the recipient has no viewing key on the discovery path.
- Check one label: `GET {aspUrl}/labels/{decimalLabelHash}/status` where `decimalLabelHash = BigInt(hash([note.label])).toString()`; statuses `approved`, `pending`, `rejected`, `unknown`.

## Transfer

Spends `ACTIVE` notes and creates a recipient note plus a change note; the chain sees counts, not sender, recipient or amount.

```ts
const prepared = await session.prepareTransfer({
  inputCommitments: [noteToSpend.commitment],
  amount: "0x11c37937e08000",
  tokenId: NATIVE_ETH,
  recipientDiscoveryData: { evmAddress: recipient },
});
const result = await session.relayTransfer(prepared.relayOptions[0]);
const recipientNote = prepared.executeOptions.recipientPendingNotes[0];
```

- Relayed: recipient gets exactly `amount`; the fee is taken on top from your change and surfaces on-chain as a nonzero public `amountOut` equal to the fee.
- Self-submit: `executeTransfer(prepared.executeOptions)`; pure transfer has `amountOut` 0, your wallet is visible.
- Max 5 inputs and 5 outputs. The SDK emits one recipient and one change note per distinct deposit label, so at most two labels per call.
- Unregistered recipient: throws `RecipientViewingKeyUnregistered` unless `recipientDiscoveryData: { evmAddress, allowOutOfBandFallback: true }`; then deliver `noteSecret` yourself.
- Other variants: `{ publicViewingKey, noteSecretsMap, hint? }` (encrypt to a known key; map keys must equal `Poseidon(recipientEvmAddress, noteSecret)`), `{ publicViewingKey, noteAddressHashes, hint? }` (payment requests), `recipientNoteAddressHashByLabel` (blind), `prepareColdStartTransfer({ ..., recipientEvmAddress })` (no keystore lookup, out-of-band).
- The proof's `context` binds `keccak256(abi.encode(transactParams, noteData))`; altering anything after proving reverts `PoolVault_ProofContextMismatch`.

## Withdraw

A transact with nonzero public `amountOut` / `tokenIdOut`, bound to the destination and to PrivacyPoolRelay as processor.

```ts
const prepared = await session.prepareWithdraw({
  inputCommitments: [noteToSpend.commitment],
  amount: "0x2386f26fc10000",
  tokenId: NATIVE_ETH,
  recipientAddress: publicDestination,
});
const receipt = await session.relayWithdraw(prepared.relayerOptions[0]);
```

- `amount` is net to the recipient; inputs cover `amount + fee`; remainder is a change note. Withdrawal amount and destination are public.
- Withdraw to a fresh address; withdrawing a whole, unusual balance can match deposit and withdrawal amounts.
- SDK 1.0.2 adds `extraGas?: boolean` on `WithdrawParams` (relayer sends native gas to the recipient, priced into the fee).
- Self-relay: pass `processorAddress: walletAddress` (default processor in `prepareWithdraw` is the zero address and reverts `PoolVault_InvalidProcessor`), then `executeWithdraw(prepared)`; the output goes to `msg.sender`.
- `registerAndWithdraw` / `prepareRegisterAndWithdrawRelay` register the keystore and withdraw in one `PrivacyPoolRelay.registerAndRelay` transaction (relayed registration via EIP-712 or ERC-1271 signature).

## Batch withdraw

Empties one asset's whole `ACTIVE` balance to one address: groups of at most 5 single-label notes, one proof per group, one `relayBatch` (atomic).

```ts
const batch = await session.prepareBatchWithdraw({
  tokenId: usdcAddress,
  recipientAddress: publicDestination,
});
const receipt = await session.relayBatchWithdraw(batch);
const selfSubmitted = await session.selfSubmitBatchWithdraw({
  tokenId: usdcAddress,
  recipientAddress: publicDestination,
  relayContractAddress: privacyPoolRelay,
});
```

- `MAX_BATCH = 10` (up to 50 input notes); requires `MAX_BATCH < PoolVault.rootHistorySize()` (10 < 16).
- Per-item fee `min(maxRelayFee, relayCost + (feeBps > 0 ? amountOut · feeBps / 10000 : flatFee))`, `maxRelayFee` 0 means no cap. Errors: `BatchRoutingInvalid`, `AssetNotRelayable`, `InfeasibleBatchFee`, `EmptyBatchSelection`, `BatchTooLarge`, `BatchRoutingMismatch`.
- Withdrawals only, not yield-to-underlying. Notes are marked `SPENT` only after every nullifier appears in the receipt's `Transacted` logs.
- Available on the production relay (mainnet, BNB, Citrea), not on the Sepolia V9 relay. Relayer route `POST /v1/quote/evm/{chainId}/batch`, then `POST /v1/relay/evm/{chainId}/batch`.

## Stealth withdraw

```ts
import {
  deriveStealthAddress,
  generateEphemeralKeyPair,
  resolveRecipient,
  toStealthAnnouncementFields,
} from "@0xbow/privacy-pools-v2-sdk/stealth";

const metaAddress = resolveRecipient({
  kind: "canonical",
  spendingPubKey: recipientSpendingPubKey,
  viewingPubKey: recipientViewingPubKey,
});
const ephemeral = generateEphemeralKeyPair(metaAddress.scheme);
const derivation = deriveStealthAddress(metaAddress, ephemeral, metaAddress.scheme);

const prepared = await session.prepareWithdraw({
  inputCommitments: [noteToSpend.commitment],
  amount: withdrawAmount,
  tokenId: NATIVE_ETH,
  recipientAddress: derivation.stealthAddress,
});

const txHash = await relayerInteractor.relayWithAnnounce(relayerInfo, {
  ...withdrawalRelayParams,
  announcement: toStealthAnnouncementFields(derivation),
});
```

`withdrawalRelayParams` are the params you would pass to `relayWithdrawal` for `prepared.relayerOptions[0]`. Recipient side: `scanAnnouncement`, `deriveStealthPrivateKey`, `verifyAnnouncementBindsToWithdrawal`. Self-submit: `prepareStealthWithdrawal` returns `{ withdraw, announce }` `EvmCall`s. Route `POST /v1/relay/evm/{chainId}/relay-and-announce`. Production relay only.

## Withdraw and swap

Processor is RelaySwaps; the full `SwapRouting` (target, approval address, output token, recipient, fee, floor, gas top-up, dust recipient, calldata) is bound in the proof's `context`. Aggregator in the box: LiFi (`LiFiSwapQuoteProvider`, behind `ISwapQuoteProvider`).

```ts
const quote = await session.prepareSwapQuote({
  relayerInfo,
  amount: withdrawAmount,
  tokenId: usdcAddress,
  outputToken: usdtAddress,
  recipientAddress: publicDestination,
  slippage: 0.005,
  extraGas: false,
});

const receipt = await session.relayWithdrawAndSwap({
  inputCommitments: [noteToSpend.commitment],
  amount: withdrawAmount,
  tokenId: usdcAddress,
  recipientAddress: publicDestination,
  outputToken: usdtAddress,
  minOutputAmount: quote.minOutputAmount,
  swapCalldata: quote.swapCalldata,
  selectedQuote: quote.selectedQuote,
  swapTarget: quote.swapTarget,
  approvalAddress: quote.approvalAddress,
  dustRecipient: quote.dustRecipient,
});
```

Build the session with `.withSwapQuoteProvider(new LiFiSwapQuoteProvider({ integrator, apiKey }))`. `toChainId` gives cross-chain delivery (zero `recipient` in the routing, enforced by the aggregator's destination executor against `destinationMinOutputAmount`; keep `fallbackAddress`). Routers must be on RelaySwaps `approvedRouters` (`UnallowedLiFiAddress`). Same-chain swaps need a nonzero `minOutputAmount`. A stale quote means re-proving. Yield-share notes go through `executeUnwrapped`. Routes: `POST /v1/quote/evm/{chainId}/swap` then `POST /v1/relay/evm/{chainId}/relay-swap`. Unavailable on Citrea.

## Reshield

Withdraw-and-swap whose aggregator route ends in `Entrypoint.deposit` (or `PPRouter.depositExactShares` for a yield share), producing a fresh unlinked note.

```ts
const estimate = await session.estimateReshieldAmount({
  relayerInfo,
  amount: spendAmount,
  tokenId: usdcAddress,
  outputToken: usdtAddress,
});
const depositResult = await session.prepareDeposit({
  tokenId: usdtAddress,
  value: estimate.noteValue,
});
const quote = await session.prepareReshieldQuote({
  relayerInfo,
  amount: spendAmount,
  tokenId: usdcAddress,
  outputToken: usdtAddress,
  depositResult,
  totalDepositCost: estimate.totalDepositCost,
});
const receipt = await session.relayReshield({
  inputCommitments: [noteToSpend.commitment],
  amount: spendAmount,
  tokenId: usdcAddress,
  outputToken: usdtAddress,
  swapCalldata: quote.swapCalldata,
  selectedQuote: quote.selectedQuote,
  swapTarget: quote.swapTarget,
  approvalAddress: quote.approvalAddress,
  dustRecipient: quote.dustRecipient,
  depositNote: quote.depositNote,
});
```

Needs both `withSwapQuoteProvider` and `withSwapAndDepositQuoteProvider`. Vetting fee read on-chain from `Entrypoint.assets(outputToken).vettingFeeBPS`. New note is `PENDING`. Cross-chain trio `estimateReshieldCrosschainAmount`, `prepareReshieldCrosschainQuote`, `relayReshieldCrosschain` (takes `toChainId`, destination-scoped `depositResult`, optional `dustRescue: { recipientIdentifier }` to a stealth address). SDK 1.0.2 also has a reshield-transfer family (`estimateReshieldTransferAmount`, `prepareReshieldTransferDeposit`, `prepareReshieldTransferQuote`, `relayReshieldTransfer` and `...Crosschain`) that the docs do not describe.

## Swap and deposit

Wallet-funded swap whose last call is the deposit; no `transact`, no relayer.

```ts
const prepared = await session.prepareSwapAndDeposit({
  fromChainId: 42161,
  inputToken: arbUsdcAddress,
  depositToken: poolUsdtAddress,
  depositAmount: depositValue,
});
const receipt = await session.executeSwapAndDeposit(prepared);
```

Needs `withSwapAndDepositQuoteProvider`. Cross-chain needs the builder's `sourceChain` (wallet, RPC, `relaySwapsAddress` on the source chain) and `fallbackAddress`. Errors `LiFiDepositCalldataNotFound`, `LiFiDepositTargetNotFound`, `InvalidSwapAndDepositParams`, `SwapAndDepositQuoteFailed`; SDK 1.0.2 adds `NativeDestinationDepositUnsupported` for a cross-chain deposit into the native coin.

## Yield deposit and withdraw

```ts
const toHex = (value: bigint): `0x${string}` => `0x${value.toString(16)}`;
const yieldSessions = session.yieldFor(ppUsdcAddress);
if (!yieldSessions) throw new Error("no yield deployment configured for this chain");

const sized = await yieldSessions.deposit.sizeSharesForBudget(100_000_000n);
const preparedDeposit = await yieldSessions.deposit.prepareYieldDeposit({
  value: toHex(sized.shares),
  maxUnderlyingIn: sized.maxUnderlyingIn,
});

const preparedWithdraw = await yieldSessions.withdraw.prepareYieldWithdraw({
  inputCommitments: [yieldNote.commitment],
  amount: sharesToRelease,
  amountOut: sharesLeavingThePool,
  recipient: publicDestination,
  slippageBps: 100n,
});
```

- Submit `preparedDeposit.approvalTxs` in order, then `depositTx`; persist `pendingNote`. Self-submit `preparedWithdraw.withdrawTx` (value = `nativeGas`).
- Relayed withdraw: `prepareYieldWithdrawRelay({ ..., signedFeeCommitment: quote.feeCommitment, extraGas: false })`, then `relayerInteractor.relayWithdrawal(relayerInfo, relayed.relayParams)` (processor = PPRouter).
- Constants: `DEPOSIT_RATE_HEADROOM_PPM` 1n, `CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM` 500n, `WITHDRAW_SLIPPAGE_BPS` 100n, `ZAP_SUPPLY_BUFFER_UNITS` 2n.
- `YIELD_DEPLOYMENTS` is empty; configure `withYieldDeployment(s)` or derive from the relayer's `/v1/details` `yield[]`. `yieldFor` is declared on `EvmPoolSession`; in SDK 1.0.2 `PoolSessionBuilder.create()` is typed to return the core `PoolSession`, so a cast to `EvmPoolSession` may be needed to reach `yieldFor` in TypeScript.
- Cannot be batched or used with stealth. Unwrap depends on Aave liquidity.

## Ragequit

Public exit that recovers a note's full value to its owner without the ASP. Use only when there is no private path.

```ts
const stuck = (await session.exportAccount()).notes.find(
  (n) => n.status === NoteStatus.PENDING || n.status === NoteStatus.REJECTED,
);
if (!stuck) throw new Error("no PENDING or REJECTED note to recover");
const receipt = await session.rageQuit({ commitment: stuck.commitment });
```

- Gate `require(msg.sender == _proof.ownerAddress())`: must be sent by the current owner (registered in the keystore); funds go to that address; full value only.
- Publishes `commitment`, `nullifierHash`, `label`, owner, asset, value; a deposit note links straight back to its `Deposited` event.
- Works while the pool is paused and without any ASP root. Does not use `depositSecret`; needs the `noteSecret`.
- SDK 1.0.2 `RageQuitParams` adds `allowUnconfirmedExit?: boolean`.
- Errors: `InvalidRageQuitParams`, `NoteNotFoundError`, `RagequitNoteAlreadyExitedError`, `RagequitAddresslessNoteError` (owner is the zero address, for example unclaimed payment-request notes), `WitnessPreparationFailed` ("Leaf not found in tree" usually means unregistered owner).
- After an external ragequit use `markNotesExited`, never `markNotesSpent`.

## Keystore registration and rotation

```ts
if (!(await session.isKeystoreRegistered())) {
  const receipts = await session.registerKeystore();
}

const viewingKey = await keystoreInteractor.getViewingKey(recipientAddress);
const recipientRegistered =
  viewingKey !== "0x0000000000000000000000000000000000000000000000000000000000000000";

const { newRevocableKeyIndex } = await session.rotateRevocableKey({
  signature,
  signerAddress,
  addressHash,
});
```

- `registerKeystore({ includeViewingKey?: boolean })` sends `setAuthPolicy` and (by default) `setViewingKey`; handles already-registered and partial cases. Never automatic.
- Rotation sends `Keystore.updateAuthPolicy(oldAuthDigest, newAuthDigest, siblingNodes)`; persist `newRevocableKeyIndex` and re-derive keys at that index for future sessions. Old proofs stay valid up to `keystoreRootLiveness` (1200 s).
- `discoverRevocableKeyIndex(config, gapLimit = 20)` recovers the index cold.

## Note management

```ts
await session.discoverNotes({ fromBlock: deployBlockHex });
const { notes } = await session.exportAccount();
const spendable = notes.filter((n) => n.status === NoteStatus.ACTIVE && n.tokenId === NATIVE_ETH);
await session.importReceivedNote(receivedNote);
```

- Discovery uses the ASP `/{chainId}/public/note-events` feed when `aspUrl` is set (RPC gap-fill past its last-synced block), else paginated `eth_getLogs` at 10k blocks per page from the sync cursor (genesis on a fresh store). Pass `fromBlock` or the builder's `deploymentBlock`.
- Without `persistentStorage` notes and cursor live in memory only. `{ type: "local" }` stores under `privacy-pool:v1:note-manager-state:{chainId}:{ownerAddress}` (lowercase).
- `importReceivedNote` requires full note material and `createdAtBlock` = `PoolVault.commitments(commitment)` timestamp; it always stores `PENDING`; owner must match the session (`InvalidNoteError`).
- Verify before spending: `PoolVault.spentNullifiers(Poseidon(privateNullifyingKey, commitment)) != 0` means spent.
- `purgePhantomNotes({ dryRun: true })` removes local notes whose commitments are not on-chain; never during an in-flight transaction.
- `exportAccount()` excludes keys but includes every `noteSecret`; `exportAccountSealed(passphrase)` / `importAccountSealed` add at-rest encryption (SDK 1.0.2).
- Avoid tight polling of `discoverNotes()`.

## Payment requests

```ts
const toHex = (value: bigint): `0x${string}` => `0x${value.toString(16)}`;
const paymentRequest = await session.generatePaymentRequest({
  amount: toHex(500000n),
  tokenId: USDC,
});
const preparedPay = await payerSession.prepareFulfillPaymentRequest({
  paymentRequest,
  inputCommitments: [noteToSpend.commitment],
});
await payerSession.relayTransfer(preparedPay.relayOptions[0]);
await session.discoverNotes();
```

- Public shape: `paymentId`, `noteAddressHashes`, `amount` (informational), `tokenId`, `tag` (`Poseidon([paymentId])`), `paymentPubKey`. Default 5 slots.
- Recipient keeps `noteSecretsMap` locally; `paymentPrivKey` is re-derived by HKDF from `viewingPrivateKey`, `ownerAddress`, `paymentId`. Losing `noteSecretsMap` means you can identify but not reconstruct the payment.
- Tags are not authenticated; pair with off-chain signatures for non-repudiation. Match received notes by `noteAddressHashes` (notes carry no `paymentId`).
- Unclaimed request notes cannot be ragequit until claimed.

## Receipts and disclosure

```ts
const recipientPending = prepared.executeOptions.recipientPendingNotes[0];
const receipt = {
  commitment: recipientPending.commitment,
  value: recipientPending.value,
  tokenId: recipientPending.tokenId,
  label: recipientPending.label,
  ownerAddress: recipientPending.ownerAddress,
  noteSecret: recipientPending.noteSecret,
  noteAddressHash: recipientPending.noteAddressHash,
};
```

Receipt JSON wrapper: `type: "privacy-pools-v2-payment-receipt"`, `version: "1"`, `pool { chainId, poolAddress, tokenId }`, `payment { fromSenderWallet, toRecipientWallet, amount, amountFormatted, txHash, explorerUrl }`, `note`, `verification { commitmentFormula, onChainCheck }`. Verification: parse, recompute `noteAddressHash`, recompute commitment with metadata `"0x0"`, check `PoolVault.commitments(commitment) != 0` at a known pool. Shared-secret disclosure: `new CryptoService().ecdh(viewingPrivateKey, ephemeralPubKey)` from the note's `Note` event (`decodeNoteData(data)`), bundle type `"privacy-pools-v2-shared-secret-disclosure"`. Viewing-key disclosure: an auditor builds a session with zeroed spend keys and the disclosed `viewingPrivateKey`/`viewingPublicKey`, then runs `discoverNotes()` (builder still requires a relayer entry and circuit artifacts).

## Self-relay

Set `processorAddress` (and for transfers `relayAddress`) to your wallet and `feeAmount: "0x0"`, then `executeTransfer(prepared.executeOptions)` or `executeWithdraw(prepared)`. Not private: your wallet is the public submitter and pays native gas.

## Recipes

- OTC private swap: each party prepares its own transfer leg; a coordinator forwards `relayOptions[0]` payloads sequentially; no atomicity unless both proofs bind `Multicall3` as processor and are wrapped in `aggregate3(requireSuccess=true)`.
- Payroll cycle: loop recipients, pick inputs label-aware and chain-verified, `prepareTransfer` + `relayTransfer`, persist a receipt per line, roll change notes forward; on `NoteNotFoundError` run `discoverNotes`.

## App-level behaviour (v2.privacypools.com)

Relayer fee about 0.1% plus a fixed gas part; "Recipient receives the exact amount" adds the fee on top (default) or deducts it. Unregistered recipients get a one-time claim link; "Register and claim" registers through a relayer for 0.1% plus gas and does not publish the viewing key. Account-key sessions can withdraw, send and swap but cannot deposit, register, claim, exit, or pay via wallet. Exit (ragequit) is sent from and paid to the owner wallet.
