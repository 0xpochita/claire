# Troubleshooting

Source: https://docs.privacypools.com/dev-guide/failure-modes, https://docs.privacypools.com/dev-guide/debugging, https://docs.privacypools.com/for-agents/overview, https://docs.privacypools.com/sdk/types-reference, https://docs.privacypools.com/sdk/pool-session, https://docs.privacypools.com/deployments/citrea, monorepo `packages/relayer/relayer/README.md`

| Symptom                                                                    | Cause                                                                                                                             | Fix                                                                                                                                                                       |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `InvalidBuilderConfig: Invalid input: expected string, received undefined` | a required config field is undefined (empty `ASP_PUBLIC_KEY`, undefined `RELAYER_ADDRESS`, empty `protocolKeys.viewingPublicKey`) | read the `path: message` prefix; only the first Zod issue is shown, so dump the config                                                                                    |
| `UnsupportedChainId`                                                       | `deployment` omitted and `DEPLOYMENTS[chainId]` missing (only Sepolia is in the table)                                            | pass `deployment`                                                                                                                                                         |
| `RecipientViewingKeyUnregistered`                                          | recipient has no viewing key in the Keystore                                                                                      | `recipientDiscoveryData: { evmAddress, allowOutOfBandFallback: true }` and deliver the `noteSecret`                                                                       |
| `RelayerRejected: PoolVault_InvalidTransactProof()` (`0x7c9a7f95`)         | local zkeys do not match the on-chain verifier (different deployment sets; also after a verifier rotation to ceremony keys)       | align SDK, circuits, verifiers and addresses                                                                                                                              |
| `PoolVault_NullifierAlreadySpent()` (`0x66f527f1`)                         | input already spent; local state lagging after a failed or partial flow                                                           | check `PoolVault.spentNullifiers(Poseidon(privateNullifyingKey, commitment))` before picking inputs; `discoverNotes()`                                                    |
| `PoolVault_InvalidProcessor()` (`0xbf5488bb`)                              | `transactParams.processor` is not the submitting contract or wallet                                                               | bind `RelayerInfo.processorAddress` (PrivacyPoolRelay) or your wallet for self-relay; `prepareWithdraw` defaults to the zero address                                      |
| `PoolVault_ProofContextMismatch()` (`0x59dfbba8`)                          | payload changed after proving (processor, note data, fee data, routing)                                                           | rebuild the proof                                                                                                                                                         |
| `PoolVault_InvalidASPRoot()`                                               | a new ASP root was published while proving                                                                                        | re-prove against `latestASPRoot()`                                                                                                                                        |
| `ASPRegistry_EmptyAssociationSet()` / every transact reverts               | no ASP root yet on the chain (Citrea as of 2026-09-22)                                                                            | wait, or ragequit                                                                                                                                                         |
| `Too many values for input signal keystoreSiblings`                        | circuits compiled with a different `keystoreMaxDepth` than the SDK                                                                | same deployment set for SDK and circuits                                                                                                                                  |
| `WitnessPreparationFailed` with "Leaf not found in tree"                   | owner never registered on the keystore, or wrong `createdAtBlock` on an imported note                                             | `registerKeystore()`; set `createdAtBlock` from `PoolVault.commitments(commitment)`                                                                                       |
| `NoteNotFoundError: Note not found: 0x…`                                   | input commitment not in the local NoteManager                                                                                     | `discoverNotes()` right before picking inputs                                                                                                                             |
| `FeeCommitmentExpired` or relayer rejection at submit                      | quote (60 to 90 s) expired during proving                                                                                         | re-run `prepareTransfer` / `prepareWithdraw`, cap retries                                                                                                                 |
| `TransactNoteNotActive`, `InsufficientTransactValue`                       | input not `ACTIVE`, or inputs do not cover amount plus fee                                                                        | select other inputs                                                                                                                                                       |
| `Entrypoint_AssetNotEnabled`                                               | asset not enabled on this chain (for example USDT on BNB, USDC on mainnet, USDT.e on Citrea)                                      | check `Entrypoint.assets(asset)`; use the yield share or another asset                                                                                                    |
| Discovery hangs, 429s                                                      | log scan from genesis at 10k blocks per page                                                                                      | set `aspUrl`, pass `fromBlock` or `deploymentBlock`, use a paid or archive RPC (BNB public RPC does not serve `eth_getLogs`; Citrea needs ranges of 1000 blocks or fewer) |
| Balance does not decrease after reload                                     | a `SPENT` update was not persisted before reload                                                                                  | `await session.discoverNotes()`; clear the store if corrupt                                                                                                               |
| HTTP 400 from relayer with gas message                                     | gas estimate above priced gas times `relay_gas_cap_multiplier`                                                                    | check the recipient's `receive()` cost                                                                                                                                    |
| HTTP 503 from a quote route                                                | `QUOTE_DEADLINE_MS` (8000) breached                                                                                               | retry                                                                                                                                                                     |
| Next.js `ENOENT` referencing an old SDK tarball hash                       | stale `.next/` cache after swapping the SDK tarball                                                                               | `rm -rf .next`; for Expo `expo start -c`                                                                                                                                  |

## Debugging

- `RelayerRejected` message contains HTTP status, status text and up to 500 characters of the body; check `err.message` first.

```ts
try {
  await session.relayTransfer(prepared.relayOptions[0]);
} catch (err) {
  if (err instanceof Error && err.name === "RelayerRejected") {
    console.error("Relayer rejected:", err.message);
  }
  throw err;
}
```

- Local state drift: `discoverNotes()`; if still wrong, clear storage (browser keys with prefix `privacy-pool:`), then rediscover with `fromBlock` set to the pool's deploy block (the cursor resets to `0x0`).
- Before spending: nullifier unspent, commitment present, label attested.
- After an external ragequit call `markNotesExited`, not `markNotesSpent` (`SPENT` is terminal and wedges discovery).
- `purgePhantomNotes({ dryRun: true })` lists local notes whose commitments are not on-chain.

## Quirks that are real

- Token ids may be checksummed or lowercase; compare consistently (`isSameToken`, `canonicalTokenAddress`).
- Processor is route-specific: PrivacyPoolRelay for transfers and withdrawals, RelaySwaps for swaps, the wrapper's PPRouter for yield-to-underlying, your wallet for self-relay.
- 5x5 circuit cap; each distinct label adds two outputs.
- Quote expiry is short relative to proving.
- `createdAtBlock` is a timestamp.
- `NoteStatus` is a string enum; compare with `NoteStatus.ACTIVE` in TypeScript.
