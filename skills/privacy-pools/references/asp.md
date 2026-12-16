# ASP (Association Set Provider)

Source: https://docs.privacypools.com/protocol/asp/what-is-an-asp, https://docs.privacypools.com/protocol/asp/attestation-flow, https://docs.privacypools.com/protocol/asp/snapshot-api, https://docs.privacypools.com/protocol/asp/query-attestation, https://docs.privacypools.com/protocol/asp/verify-asp-root, https://docs.privacypools.com/concepts/asp-attestation, https://docs.privacypools.com/protocol/contracts/asp-registry, https://docs.privacypools.com/operations/deposit, deployment pages, monorepo `packages/contracts/src/interfaces/IASPRegistry.sol`, `packages/mock-asp`

## What it does

- Watches deposits, applies compliance policy (sanctions screening, blocklist checks, AML rules), builds a Merkle root over approved deposit labels, and publishes it to `ASPRegistry` through a `POSTMAN_ROLE` holder calling `updateASPRoot(root, ipfsCID)`. Serves a snapshot API.
- Receives each deposit's opening (value, tokenId, noteAddressHash, depositSecret) encrypted to its X25519 key (`aspCiphertext` passed to `Entrypoint.deposit`, emitted by `ASPRegistry.LabelRegistered`).
- Never holds keys, custodies or moves funds, signs for users, or decrypts transfer note payloads.
- Trust scope: liveness and honesty. A refused or stuck deposit is recovered by ragequit. A malicious postman could approve labels it should not; there is no on-chain rollback.
- Each pool runs a single ASP today; more could be added by extending `POSTMAN_ROLE`.

## Instances

| Network                                  | Base URL                   | X25519 public key                                                    |
| ---------------------------------------- | -------------------------- | -------------------------------------------------------------------- |
| Ethereum, BNB Chain, Citrea (production) | `https://api-v2.0xbow.io`  | `0x3f651e2321b9b78c3690064b025b610942cbf755e28d44726378cf853cfd8f34` |
| Sepolia (dev)                            | `https://api-dev.0xbow.io` | `0x18656ba6d7862cb11d995afe20bf8761edee05ec28aa29bfbcf31ebd19dede71` |

Encrypting a deposit's label opening to the wrong key makes the deposit unattestable. Root state on 2026-09-22: published on Ethereum and BNB Chain; none on Citrea (`latestASPRoot()` reverts `ASPRegistry_EmptyAssociationSet`, all transacts revert, ragequit works).

## Attestation timeline

1. T+0: `Entrypoint.deposit()` confirms; `PoolVault.commitments(commitment)` returns a timestamp; note `PENDING`.
2. T+seconds: ASP indexer reads `LabelRegistered`, decrypts, recomputes the label, queues it.
3. T+up to 7 days: policy applied (often within an hour; app docs say "minutes to an hour on mainnet").
4. T+minutes: new root; `POSTMAN_ROLE` calls `ASPRegistry.updateASPRoot(root, ipfsCID)` (one transaction, about 15 s on Sepolia).
5. Next `session.discoverNotes()`: note `PENDING` to `ACTIVE`.

Failure: ASP downtime keeps notes `PENDING`; policy rejection moves them to `REJECTED`; both recover through ragequit. An approved label can later be revoked (`ACTIVE` to `REJECTED`).

## HTTP endpoints

| Method | Path                                                                      | Notes                                                                                                                                                                      |
| ------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/{chainId}/public/note-events?since={fromBlock}&until={toBlock}`         | encrypted Note-event payloads; primary feed of `discoverNotes()` (RPC gap-fill past the ASP's last-synced block); the SDK also sends `entrypoint`                          |
| GET    | `/{chainId}/public/event-snapshot/payload?entrypoint={entrypointAddress}` | pre-indexed deposits, transacts, ragequits; `entrypoint` required; used for status reconciliation (spent, ragequit, phantom-purge)                                         |
| GET    | `/association-set/root?chainId={chainId}&entrypoint={entrypoint}`         | current association-set root                                                                                                                                               |
| GET    | `/association-set/leaves?chainId={chainId}&entrypoint={entrypoint}`       | approved-label leaves                                                                                                                                                      |
| GET    | `/labels/{decimalLabelHash}/status`                                       | `approved`, `pending`, `rejected`, `unknown`; path segment is `Poseidon(label)` as a decimal integer; SDK calls it path-only, frontends may add `chainId` and `entrypoint` |
| GET    | `/public-key`                                                             | ASP X25519 public key                                                                                                                                                      |
| GET    | `/global/public/entrypoints`                                              | entrypoint list; match your PoolVault to resolve the entrypoint on multi-pool chains                                                                                       |

Snapshot response (abridged):

```json
{
  "chainId": "11155111",
  "snapshotBlockNumber": "10881152",
  "generatedAt": "2026-05-19T19:57:03.712Z",
  "deposits": [
    {
      "txHash": "0x...",
      "logIndex": 549,
      "depositAddress": "0x...",
      "outputCommitment": "31452408...",
      "depositedValue": "10000000000000000",
      "fee": "0",
      "blockNumber": "10758126",
      "blockTimestamp": "2026-04-29T21:41:12.000Z",
      "asset": "0xeeee..."
    }
  ],
  "transacts": [],
  "ragequits": []
}
```

The snapshot is regenerated every few seconds, is public (full event timeline including value distributions), is a few hundred kilobytes on Sepolia and grows linearly. HTTP only; poll every 5 to 10 s for a live UI and watch the chain tip. The SDK falls back to chunked `eth_getLogs` when the ASP returns 404 or is unavailable.

## Check one deposit

```ts
const hashService = await PoseidonHashService.create();
const labelHash = hashService.hash([note.label]);
const decimalLabelHash = BigInt(labelHash).toString();
const attestation = await fetch(`${aspUrl}/labels/${decimalLabelHash}/status`).then((r) =>
  r.json(),
);
if (attestation.status === "rejected") {
  await session.rageQuit({ commitment: note.commitment });
}
```

## Verify the root on-chain

```ts
const aspRoot = await fetch(
  `${aspUrl}/association-set/root?chainId=${chainId}&entrypoint=${entrypointAddress}`,
).then((r) => r.json());
const onChainLatest = await publicClient.readContract({
  address: aspRegistryAddress,
  abi: ASP_REGISTRY_ABI,
  functionName: "latestASPRoot",
});
if (BigInt(aspRoot.root) !== onChainLatest) throw new Error("ASP's claimed root is not the latest");
```

`ASPRegistry` has `latestASPRoot()`, `latestIPFSCID()`, `associationSets(uint256) -> { root, ipfsCID }` (append-only history). There is no `isRootKnown` or `currentRoot`. `PoolVault.transact` requires the proof's `associationSetRoot == latestASPRoot()` (strict equality, `PoolVault_InvalidASPRoot`), so a new root invalidates in-flight proofs: fetch the root as late as possible and be ready to rebuild. Ragequit never checks it. SDK: `ASPRegistryInteractor.getLatestASPRoot()`, `getLatestAssociationSetData()`.

## SDK wiring

`aspUrl` selects `HttpASPDataProvider` (scopes requests by `chainId` and `entrypoint`); `ipfsGatewayUrl` selects `IpfsASPDataProvider` (root and leaves from IPFS via the registry's CID); `.withAspDataProvider()` / `.withAspClient()` inject custom ones. `aspPublicKey` can be passed to skip fetching `/public-key`. `utils.encodeASPCipherText` / `utils.decodeASPCipherText` handle the label-opening ciphertext.

## Mock ASP (monorepo)

`packages/mock-asp` (`@privacy-pools-v2/mock-asp`, entry points `.`, `./evm`, `./stellar`; `pnpm start:evm`, `pnpm start:stellar`) is a local stand-in used by the e2e suites; the sample app also has `sample:aspListener` and `sample:computeAspRoot` scripts (need `ASP_PRIVATE_KEY` and a `POSTMAN_ROLE` key).
