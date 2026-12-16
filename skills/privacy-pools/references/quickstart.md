# Quickstart

Source: https://docs.privacypools.com/introduction/quickstart, https://docs.privacypools.com/recipes/single-deposit-withdraw, https://docs.privacypools.com/dev-guide/local-setup, https://docs.privacypools.com/guides/integration-architecture, monorepo `CHANGELOG.md`, `packages/evm-sdk/CHANGELOG.md`, `apps/sample/src/builder/poolSessionBuilder.ts`, `apps/sample-web/src/FetchCircuitArtifacts.ts`

## 1. Get the SDK

Two sources disagree on packaging:

- The docs (Quickstart, Single deposit and withdraw) say the SDK `@privacy-pools-v2/sdk` "is not yet publicly available" and partners consume it from the monorepo as a workspace dependency (request access via X, `@0xbowio`).
- The monorepo at commit `61fac03` (2026-10-20) splits the SDK into `packages/core-sdk` and `packages/evm-sdk` (workspace names `@privacy-pools-v2/core-sdk`, `@privacy-pools-v2/evm-sdk`) and its changelog says evm-sdk is "Published to npmjs.org as `@0xbow/privacy-pools-v2-sdk`" with core-sdk inlined, entry points `.`, `./batch-fee`, `./stealth`. Version 1.0.2 matches the repo commit.

```bash
npm install @0xbow/privacy-pools-v2-sdk@1.0.2 viem
```

Import paths in this skill use `@0xbow/privacy-pools-v2-sdk`. Inside the monorepo the same symbols come from `@privacy-pools-v2/evm-sdk`; the docs' snippets use `@privacy-pools-v2/sdk`.

## 2. Connect a wallet (Sepolia quickstart)

```ts
import { createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

const rpcUrl = process.env.RPC_URL;
if (!rpcUrl) throw new Error("set RPC_URL to an HTTPS JSON-RPC endpoint");

const account = privateKeyToAccount(process.env.PRIVATE_KEY as Hex);
const walletClient = createWalletClient({ account, chain: sepolia, transport: http(rpcUrl) });
const address = account.address;
```

## 3. Derive protocol keys

```ts
const payload = buildSecretDerivationPayload(address);
const signature = await walletClient.signTypedData(payload);

const crypto = new CryptoService();
const keys = crypto.deriveKeysFromSignature({
  signature,
  signerAddress: address,
  addressHash: payload.message.addressHash,
  revocableKeyIndex: "0x0",
});
```

`buildSecretDerivationPayload` is not exported by the SDK; copy it from `apps/sample/src/keystore/secretDerivationPayload.ts` (reproduced in [concepts.md](concepts.md#keys)). Fresh accounts use `revocableKeyIndex: "0x0"`; after a rotation reuse the returned index.

## 4. Build a PoolSession

```ts
const session = await PoolSessionBuilder.fromConfig({
  chainId: 11155111,
  rpcUrl,
  ownerAddress: address,
  protocolKeys: { ...keys, revocableKeyIndex: "0x0" },
  aspUrl: "https://api-dev.0xbow.io",
  relayers: [
    {
      url: "https://relayer-v2-staging-149184580131.us-east1.run.app",
      name: "0xBow Relayer",
      chainId: 11155111,
      chainType: "evm",
      status: "active",
      address: "0x4Ba5fF376865b370790A56276C63e7984DCFf1f7",
      processorAddress: "0x762665Dc7aAeeA25DC1759AEBef1F61730497f6e",
    },
  ],
  walletInteractor: { type: "viem", walletClient },
})
  .withCircuitArtifacts(new FetchCircuitArtifacts("/circuits"))
  .create();
```

- `FetchCircuitArtifacts` is a sample-app helper (`apps/sample-web/src/FetchCircuitArtifacts.ts`), not an SDK export. Alternatives: `circuitArtifactsDir` (Node, local `packages/circuits/build/`) or `circuitGatewayUrls` plus `circuitManifest: DEFAULT_CIRCUIT_MANIFEST` (IPFS). See [circuits.md](circuits.md).
- `address` is the relayer's signing wallet; `processorAddress` is the PrivacyPoolRelay contract the relayer submits through. Proofs bind to the processor, so it must match what the relayer uses.
- For production chains also pass `deployment` (see [deployments.md](deployments.md)).

## 5. Register on the keystore

Register before you spend. A deposit by an unregistered wallet can be neither spent nor ragequit until its owner registers.

```ts
if (!(await session.isKeystoreRegistered())) {
  await session.registerKeystore();
}
```

Two transactions (`setAuthPolicy`, `setViewingKey`).

## 6. Deposit

```ts
const NATIVE_ETH = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
const receipt = await session.deposit({
  tokenId: NATIVE_ETH,
  value: "0x2386f26fc10000",
});
console.log("deposit landed:", receipt.txHash);

await session.discoverNotes();
const active = (await session.exportAccount()).notes.filter((n) => n.status === NoteStatus.ACTIVE);
console.log(`${active.length} spendable note(s)`);
```

`0x2386f26fc10000` is 0.01 ETH in wei. The note stays `PENDING` until the ASP approves (often within an hour, up to 7 days); then `discoverNotes()` promotes it to `ACTIVE`.

## 7. Private transfer

```ts
const recipientAddress = "0x...";
const myNotes = (await session.exportAccount()).notes.filter((n) => n.status === NoteStatus.ACTIVE);
const noteToSpend = myNotes[0];

const prepared = await session.prepareTransfer({
  inputCommitments: [noteToSpend.commitment],
  amount: "0x11c37937e08000",
  tokenId: NATIVE_ETH,
  recipientDiscoveryData: { evmAddress: recipientAddress },
});

const result = await session.relayTransfer(prepared.relayOptions[0]);
console.log("transfer landed:", result.txReceipt.txHash);
```

`0x11c37937e08000` is 0.005 ETH. The recipient must have a registered viewing key, or pass `allowOutOfBandFallback: true` and hand over `prepared.executeOptions.recipientPendingNotes[0].noteSecret`.

## 8. Withdraw (single deposit and withdraw recipe)

```ts
let note;
while (!note || note.status !== NoteStatus.ACTIVE) {
  await new Promise((r) => setTimeout(r, 10_000));
  await session.discoverNotes();
  note = (await session.exportAccount()).notes[0];
}

const prepared = await session.prepareWithdraw({
  inputCommitments: [note.commitment],
  amount: netRecipientAmount,
  tokenId: NATIVE_ETH,
  recipientAddress: publicDestination,
});
const result = await session.relayWithdraw(prepared.relayerOptions[0]);
console.log("Withdrawn:", result.txHash);
```

`amount` is the net amount the recipient receives; the inputs must cover `amount + relayer fee` (fee in the withdrawn asset); the remainder returns as a change note. ERC-20 deposits approve the Entrypoint automatically when allowance is short.

## Local setup and sample app

Prerequisites: Node 18+ (20 LTS recommended), pnpm 10.27.0 (root `packageManager`), Foundry, Circom, git-lfs (circuit artifacts are LFS-tracked), a Sepolia RPC and Sepolia ETH.

```bash
git lfs install
git clone https://github.com/0xbow-io/privacy-pools-v2-monorepo.git
cd privacy-pools-v2-monorepo
pnpm install
pnpm --filter @privacy-pools-v2/evm-sdk build
cd apps/sample
cp .env.example .env
pnpm check:registerKeystore
pnpm check:deposit
pnpm check:transferToEVMAddress
pnpm check:withdraw
pnpm check:ragequit
```

The docs show `git clone https://github.com/0xbow-io/v2-monorepo.git` and `pnpm --filter @privacy-pools-v2/sdk build` (pre-split names). `apps/sample/.env.example` keys: `RPC_URL`, `CHAIN_ID`, `PRIVATE_KEY`, `ENTRYPOINT_ADDRESS`, `KEYSTORE_ADDRESS`, `POOL_ADDRESS`, `ASP_REGISTRY_ADDRESS`, `TOKEN_ID`, `DEPOSIT_AMOUNT`, `PRIVATE_NULLIFYING_KEY`, `PRIVATE_REVOCABLE_KEY`, `VIEWING_PRIVATE_KEY`, `VIEWING_PUBLIC_KEY`, `ASP_PUBLIC_KEY`, `ASP_URL`, `RELAYER_URL`, `RELAYER_ADDRESS`, `RELAYER_PROCESSOR_ADDRESS`. All `check:*` scripts are listed in [monorepo.md](monorepo.md).

## Integration architecture rules

- Proving and witness preparation run client-side; note secrets, derived keys and witnesses never leave the device.
- One session per wallet-and-chain pair, held in memory, rebuilt on change; never persist the session or derived keys.
- Persist per owner and chain: note state and sync cursor (`exportAccount()`), payment-request state, receipts you issue.
- Circuit artifacts total roughly a gigabyte (transact proving keys under 20 MB to nearly 70 MB each, deposit a few MB); host them statically and fetch per circuit shape; prove off the main thread, one proof at a time.
- Ask for the derivation signature only on a user action.
- Register before quoting; verify inputs on-chain (nullifier unspent, commitment present, label attested) before proving; quote, then prove, then submit; check recipient registration before building.
- Dependencies degrade: RPC (chunk `eth_getLogs`), ASP (falls back to RPC scans), relayer (configure more than one, fall back to self-relay which exposes your wallet).
- Treat the contract's already-set registration error as success when another tab registered first.
