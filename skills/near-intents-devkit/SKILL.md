---
name: near-intents-devkit
description: Covers the NEAR Intents developer kits - the Intents Swap React widget (@aurora-is-near/intents-swap-widget, -standalone, WidgetConfigProvider, Widget, Widget Studio apiKey, theming, onMsg, makeTransfer) and the low-level Intents SDK (@defuse-protocol/intents-sdk, IntentsSDK, processWithdrawal, signAndSendIntent, intent signers, HOT/PoA/Omni bridge routes). Use when embedding a swap UI in React or Next.js, withdrawing from NEAR Intents, signing custom intents in TypeScript, or choosing between the widget, Intents SDK and 1Click Swap SDK.
---

# NEAR Intents Devkit

Two TypeScript toolkits sit on top of NEAR Intents:

- **Intents Swap Widget** (by Aurora): a drop-in React cross-chain swap UI. It requests a quote, gets a one-time deposit address, has the user's wallet send funds there, and polls until solvers settle. It never holds user funds.
- **Intents SDK** (`@defuse-protocol/intents-sdk`): a low-level protocol client. It signs intents with an account key, publishes them to the relayer, tracks settlement, and withdraws balances already inside NEAR Intents to external chains via HOT, PoA and Omni bridges. It does not implement deposits.

A third option, the **1Click Swap SDK** (`@defuse-protocol/one-click-sdk-typescript`, plus Go and Rust), is a generated REST client for the 1Click Swap API: quote, deposit to an address, poll status. It is summarised in `references/choosing-an-sdk.md` and covered in depth by the near-intents-1click-api skill.

## Which one

| Situation                                                          | Use                                                           |
| ------------------------------------------------------------------ | ------------------------------------------------------------- |
| React app, want a swap UI, no wallet code yet                      | Widget, `@aurora-is-near/intents-swap-widget-standalone`      |
| React app with existing wallet connection, or TON users            | Widget, `@aurora-is-near/intents-swap-widget` + chain plugins |
| Non-React page                                                     | Widget iframe link from Widget Studio                         |
| Backend or custom UI doing cross-chain swaps from any chain        | 1Click Swap SDK (near-intents-1click-api)                     |
| Funds already in a NEAR Intents account, withdraw to another chain | Intents SDK `processWithdrawal`                               |
| Custom intents (`transfer`, atomic batches), nonce invalidation    | Intents SDK `signAndSendIntent`                               |

The docs label the Intents SDK as low-level and point swap use cases to the 1Click Swap API.

## Key values

| Item                                              | Value                                                                                                       |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Widget Studio (API key, fees, design, embed code) | https://studio.aurora.dev (near-intents.org links https://intents.aurora.dev/)                              |
| Widget docs                                       | https://docs.aurora.dev/intents-swap/widget-configuration/get-started.md (formerly docs.intents.aurora.dev) |
| Widget repo                                       | https://github.com/aurora-is-near/intents-swap-widget                                                       |
| Intents SDK repo                                  | https://github.com/defuse-protocol/sdk-monorepo/tree/main/packages/intents-sdk                              |
| 1Click base URL                                   | `https://1click.chaindefuser.com`                                                                           |
| Verifier contract                                 | `intents.near`                                                                                              |
| Testnet                                           | None. Use small amounts.                                                                                    |

## React widget

### Install

```bash
npm install @aurora-is-near/intents-swap-widget-standalone
npm install @aurora-is-near/intents-swap-widget @aurora-is-near/intents-swap-widget-evm
```

The first line is the standalone package; the second is core plus the EVM plugin when you manage wallets yourself.

Requires React `>=18.2.0`. Get an `apiKey` from Widget Studio; the README marks it required and states it is not secret.

### Next.js App Router (client component)

The widget uses React context and hooks, so it must render inside a Client Component. The docs do not cover Next.js specifically; the following applies standard App Router rules to the documented API.

`app/globals.css` (already imported by `app/layout.tsx`):

```css
@import "@aurora-is-near/intents-swap-widget/styles.css";
```

`app/swap/swap-widget.tsx`:

```tsx
"use client";

import { Widget, WidgetConfigProvider } from "@aurora-is-near/intents-swap-widget-standalone";

export function SwapWidget() {
  return (
    <WidgetConfigProvider
      config={{
        apiKey: process.env.NEXT_PUBLIC_INTENTS_WIDGET_API_KEY!,
        allowedChainsList: ["eth", "base", "arb", "sol", "near"],
        appFees: [{ recipient: "your-app.near", fee: 20 }],
        slippageTolerance: 50,
      }}
    >
      <Widget onMsg={(msg) => msg.type === "on_transfer_success" && console.log(msg.hash)} />
    </WidgetConfigProvider>
  );
}
```

`app/swap/page.tsx` (Server Component):

```tsx
import { SwapWidget } from "./swap-widget";

export default function SwapPage() {
  return <SwapWidget />;
}
```

Core package with your own EVM wallet (inside the same kind of `'use client'` file):

```tsx
import { Widget, WidgetConfigProvider } from "@aurora-is-near/intents-swap-widget";
import { evm } from "@aurora-is-near/intents-swap-widget-evm";

export function SwapWidget() {
  const { address, connect, disconnect } = useYourEvmWallet();

  return (
    <WidgetConfigProvider
      config={{
        apiKey: process.env.NEXT_PUBLIC_INTENTS_WIDGET_API_KEY!,
        connectedWallets: { default: address },
        providers: { evm: window.ethereum },
        plugins: { evm },
        onWalletSignin: connect,
        onWalletSignout: disconnect,
      }}
    >
      <Widget />
    </WidgetConfigProvider>
  );
}
```

Client Components still prerender on the server, so `window.ethereum` throws there. Either guard it (`typeof window !== 'undefined' ? window.ethereum : undefined`) or load the component with `next/dynamic` and `ssr: false` from another Client Component.

### Most used config

| Option                                                                          | Purpose                                                                                                               |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `apiKey`                                                                        | Widget Studio key                                                                                                     |
| `connectedWallets`, `providers`, `plugins`, `onWalletSignin`, `onWalletSignout` | Core package wallet wiring (set automatically and ignored in standalone)                                              |
| `allowedChainsList`, `allowedTokensList`, `allowedSource*`/`allowedTarget*`     | Restrict chains/tokens (chain IDs like `eth`, `base`, `sol`, `near`, `ton`)                                           |
| `defaultSourceToken`, `defaultTargetToken`                                      | Preselect, or `null`                                                                                                  |
| `appFees`                                                                       | `[{ recipient: '<intents account>', fee: <bps> }]`                                                                    |
| `slippageTolerance`                                                             | bps, `100` = 1%                                                                                                       |
| `sendAddress`                                                                   | Fixed recipient                                                                                                       |
| `fetchQuote`                                                                    | Proxy quote requests through your backend                                                                             |
| `alchemyApiKey`, `tonCenterApiKey`                                              | Reliable balances (recommended in production)                                                                         |
| `confidentialMode`                                                              | `'public' \| 'confidential' \| 'user-choice'`                                                                         |
| `theme`                                                                         | `colorScheme`, `accentColor`, `backgroundColor`, `stylePreset` (`'clean' \| 'bold'`), `borderRadius`, `showContainer` |

Components: `Widget` (`defaultMode: 'swap' | 'topup'`), `WidgetSwap`, `WidgetDepositMode`, `WidgetDeposit`, `WidgetWithdraw`. Widget props: `onMsg`, `makeTransfer`, `isFullPage`, `isLoading`, `FooterComponent`. Full list in `references/react-widget.md`.

## Intents SDK

### Install

```bash
npm install @defuse-protocol/intents-sdk --save-exact && npm install near-api-js
```

### Withdraw from NEAR Intents (server-side)

```typescript
import {
  IntentsSDK,
  createIntentSignerNearKeyPair,
  FeeExceedsAmountError,
  MinWithdrawalAmountError,
} from "@defuse-protocol/intents-sdk";
import { KeyPair } from "near-api-js";

const sdk = new IntentsSDK({
  referral: "your-referral-code",
  intentSigner: createIntentSignerNearKeyPair({
    signer: KeyPair.fromString(process.env.NEAR_PRIVATE_KEY as `ed25519:${string}`),
    accountId: "your-account.near",
  }),
});

const withdrawalParams = {
  assetId: "nep141:usdt.tether-token.near",
  amount: 1000000n,
  destinationAddress: "0x742d35Cc6634C0532925a3b8D84B2021F90a51A3",
  feeInclusive: false,
};

try {
  const fee = await sdk.estimateWithdrawalFee({ withdrawalParams });
  console.log("fee", fee.amount);

  const result = await sdk.processWithdrawal({ withdrawalParams });
  console.log(result.intentHash, result.intentTx.hash, result.destinationTx);
} catch (error) {
  if (error instanceof FeeExceedsAmountError || error instanceof MinWithdrawalAmountError) {
    console.error(error.message);
  }
  throw error;
}
```

### Custom intent

```typescript
const { intentHash } = await sdk.signAndSendIntent({
  intents: [
    {
      intent: "transfer",
      receiver_id: "recipient.near",
      tokens: { "usdt.tether-token.near": "1000000" },
    },
  ],
});

const intentTx = await sdk.waitForIntentSettlement({ intentHash });
const status = await sdk.getIntentStatus({ intentHash });
```

Status values: `PENDING`, `TX_BROADCASTED`, `SETTLED`, `NOT_FOUND_OR_NOT_VALID`.

### Constructor options

| Option          | Notes                                                                                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `referral`      | Required                                                                                                                                                         |
| `intentSigner`  | `createIntentSignerNearKeyPair`, `createIntentSignerNEP413` (custom/wallet `signMessage`), `createIntentSignerViem` (ERC-191). Or `sdk.setIntentSigner()` later. |
| `rpc`           | `{ [Chains.Near]: [...], [Chains.Polygon]: [...] }`                                                                                                              |
| `bridgeConfigs` | `{ [RouteEnum.HotBridge]: { feesPrefunded: true } }` or `{ prefundedFeesTokens: [...] }`                                                                         |

Routes (`RouteEnum`): `hot_bridge`, `poa_bridge`, `omni_bridge`, `near_withdrawal`, `virtual_chain` (needs `routeConfig` from `createVirtualChainRoute`), `internal_transfer`. Chosen automatically from the asset ID.

## Gotchas

- Widget styles are not auto-loaded: import `@aurora-is-near/intents-swap-widget/styles.css`. A global CSS reset strips widget spacing unless wrapped in `@layer base { ... }`.
- Core package: without the matching plugin you get `No EVM transfer configured` / `EVM transfers are not supported. Add the EVM plugin ...`; without `onWalletSignin` the button reads "Connect wallet" and is disabled. NEAR needs no plugin; TON needs a custom `makeTransfer`.
- Standalone ignores `connectedWallets` and has no TON wallet support.
- Duplicate `valtio`, `@reown/*`, `@solana/*` versions break the widget; pin with `resolutions` / `overrides` (list in `references/react-widget.md`).
- Docs disagree on `theme` placement: inside `config` (theming page) vs a separate `theme` prop on `WidgetConfigProvider` (READMEs). Check the installed `WidgetConfig` type.
- Without `alchemyApiKey`, balances use public RPCs (Solana falls back to `https://solana-rpc.publicnode.com`) and can load forever under rate limits.
- `extraQuoteParameters.customRecipientMsg` is experimental and can lose funds if the NEAR recipient lacks `ft_on_transfer` or storage deposit.
- Intents SDK is pre-1.0; install with `--save-exact` as documented.
- Intents SDK withdrawal `amount` is a `bigint` in smallest units; `transfer` intent `tokens` values are strings.
- `feeInclusive: true` deducts the fee from `amount`; it throws `FeeExceedsAmountError` if the fee is larger. PoA routes enforce per-token minimums (`MinWithdrawalAmountError`).
- `estimateWithdrawalFee` runs validation and throws on invalid destination, below-minimum amount, missing Stellar trustline (`TrustlineNotFoundError`), or token absent on the Omni destination (`TokenNotFoundInDestinationChainError`).
- Completion waits run up to a chain-specific p99 timeout and throw `PollTimeoutError`; pass `signal: AbortSignal.timeout(ms)`. For batches with mixed chains prefer `createWithdrawalCompletionPromises`.
- Never put an account private key in browser code. In browsers use `createIntentSignerNEP413` with the wallet's NEP-413 `signMessage`, or `createIntentSignerViem` with a wallet account.
- The Intents SDK has no deposit support; funds must already be in NEAR Intents (for example delivered by a 1Click swap with `recipientType: INTENTS`).

## References

| File                            | Read when                                                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `references/react-widget.md`    | Every widget package, component, prop, config option, chain ID, wallet provider shape (EVM, Solana, Privy, Stellar, NEAR), theming, CSS variables, localisation, events, `makeTransfer`, subpath exports, troubleshooting |
| `references/intents-sdk.md`     | Every IntentsSDK method and option, signers, asset IDs, withdrawal params, batch withdrawals, routes and bridges, prefunded fees, hooks, payload builder, nonces, errors                                                  |
| `references/choosing-an-sdk.md` | Comparing widget, Intents SDK and 1Click Swap SDK (auth, signing, flows, statuses) and a 1Click SDK quick example                                                                                                         |

Related skills: near-intents (overview), near-intents-1click-api (1Click Swap API and SDK), near-intents-verifier-contract (intent primitives, nonces, `intents.near`), near-intents-market-makers (solvers, nonce invalidation use), near-intents-agent-api.
