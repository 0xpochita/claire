# React Widget (Intents Swap Widget)

Source: https://docs.near-intents.org/integration/devkit/react-widget.md, https://docs.aurora.dev/intents-swap/what-is-swap-widget.md, https://docs.aurora.dev/intents-swap/widget-integration.md, https://docs.aurora.dev/intents-swap/widget-configuration/get-started.md, https://docs.aurora.dev/intents-swap/widget-configuration/theming.md, https://docs.aurora.dev/intents-swap/widget-configuration/wallet-connection.md, https://docs.aurora.dev/intents-swap/widget-configuration/widgets.md, https://docs.aurora.dev/intents-swap/widget-configuration/localisation.md, https://docs.aurora.dev/intents-swap/widget-configuration/troubleshooting.md, npm READMEs of `@aurora-is-near/intents-swap-widget` and `@aurora-is-near/intents-swap-widget-standalone` (fetched 2026-12)

The widget is built and maintained by Aurora. The near-intents.org page is a short quickstart and links to the Aurora docs (`docs.intents.aurora.dev`, now served from `docs.aurora.dev`) for the full reference.

## Packages

| Package                                          | Purpose                                                                                                  |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `@aurora-is-near/intents-swap-widget`            | Core. You connect wallets yourself and pass `connectedWallets`, `providers`, `plugins`.                  |
| `@aurora-is-near/intents-swap-widget-standalone` | Core plus a built-in wallet modal. Re-exports everything from core; only `WidgetConfigProvider` differs. |
| `@aurora-is-near/intents-swap-widget-evm`        | Network plugin `evm` (Ethereum, Base, Arbitrum, BSC, Polygon, Optimism, Avalanche, Aurora, ...)          |
| `@aurora-is-near/intents-swap-widget-solana`     | Network plugin `sol`                                                                                     |
| `@aurora-is-near/intents-swap-widget-stellar`    | Network plugin `stellar`                                                                                 |

NEAR support is built into core and needs no plugin. TON and other chains have no plugin: supply a custom `makeTransfer`.

Peer dependencies (npm registry): `react >=18.2.0`, `react-dom >=18.2.0`.

```bash
npm install @aurora-is-near/intents-swap-widget
npm install @aurora-is-near/intents-swap-widget-evm
npm install @aurora-is-near/intents-swap-widget-solana
npm install @aurora-is-near/intents-swap-widget-stellar
```

or

```bash
npm install @aurora-is-near/intents-swap-widget-standalone
```

## Integration options

|                                   |  iframe  |                  Standalone package                  |       Core package        |
| --------------------------------- | :------: | :--------------------------------------------------: | :-----------------------: |
| Setup effort                      |  1 line  |                       ~5 lines                       |         Moderate          |
| Wallet connection                 | Built in | Built in (AppKit, NEAR Connect, Stellar Wallets Kit) |           Yours           |
| TON wallets                       |    -     |                          No                          |            Yes            |
| Hooks and events (`onMsg`)        |    No    |                         Yes                          |            Yes            |
| Custom transfers (`makeTransfer`) |    No    |                         Yes                          |            Yes            |
| Bundle size control               |    -     |               All chain SDKs included                | Only adapters you install |

The iframe link and a ready-made React snippet come from Widget Studio ("Embed in your app" -> "Generate a new link to embed" or "Use React code snippet").

## Widget Studio and API key

- Widget Studio: https://studio.aurora.dev (the near-intents.org page links to https://intents.aurora.dev/ as "Intents Widget Studio").
- Studio issues the `apiKey`, configures fees per key, networks, tokens, default sell token, confidentiality mode, design (Clean or Bold, accent/background colours, corner radius, container), live preview, embed code and CSV reports.
- The npm README marks `apiKey` as required and states the key is not secret and is safe to ship in front-end code.
- Routing: the README describes it as "NEAR Intents via the Aurora Intents API (1Click-compatible)". Flow: quote (with apiKey, fees, slippage) -> one-time deposit address -> user signs transfer via the chain plugin -> solvers fill -> widget polls status. The widget never holds user funds.

## Minimal usage

```tsx
import { WidgetConfigProvider, Widget } from "@aurora-is-near/intents-swap-widget";

export default function App() {
  return (
    <WidgetConfigProvider config={{ appName: "MyApp" }}>
      <Widget />
    </WidgetConfigProvider>
  );
}
```

Standalone (wallet modal built in):

```tsx
import "@aurora-is-near/intents-swap-widget/styles.css";

import { Widget, WidgetConfigProvider } from "@aurora-is-near/intents-swap-widget-standalone";

export function Swap() {
  return (
    <WidgetConfigProvider config={{ apiKey: "YOUR_STUDIO_API_KEY" }}>
      <Widget />
    </WidgetConfigProvider>
  );
}
```

Styles must be imported, either in JS or CSS:

```css
@import "@aurora-is-near/intents-swap-widget/styles.css";
```

## Components

| Component                          | Use                                                                                             |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `Widget`                           | Default. Full widget with settings and history. `defaultMode`: `'swap'` (default) or `'topup'`. |
| `WidgetSwap`                       | Swap form only                                                                                  |
| `WidgetDepositMode`                | Top-up form: receive a fixed token, pay from a wallet or an external-wallet QR code             |
| `WidgetDeposit` / `WidgetWithdraw` | Move funds into or out of your app's Intents account (requires `enableAccountAbstraction`)      |

The near-intents.org page also mentions a `WidgetTransfer` component; the Aurora docs and README list `WidgetDeposit`/`WidgetDepositMode` instead and do not mention `WidgetTransfer`. Treat `WidgetTransfer` as unverified.

### Widget props

| Prop              | Description                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| `defaultMode`     | `Widget` only. `'swap'` (default) or `'topup'`.                                                                       |
| `isFullPage`      | Shown in the near-intents.org example. No further documentation.                                                      |
| `isLoading`       | Shown in the near-intents.org example (wallet connecting state).                                                      |
| `FooterComponent` | Shown in the near-intents.org example: a React element rendered as footer, e.g. a connect button.                     |
| `makeTransfer`    | Custom deposit transfer. Called with `(args: MakeTransferArgs, widgetType)`. Must return `{ hash, transactionLink }`. |
| `onMsg`           | Event listener for the transfer pipeline.                                                                             |

```tsx
import { WidgetConfigProvider, Widget } from "@aurora-is-near/intents-swap-widget";
import { useAppKitWallet } from "./hooks/useAppKitWallet";
import { WalletConnectButton } from "./components/WalletConnectButton";

export const SimpleWidgetDemo = () => {
  const { address: walletAddress, isConnecting: isLoading } = useAppKitWallet();

  return (
    <WidgetConfigProvider config={{ connectedWallets: { default: walletAddress } }}>
      <Widget isFullPage isLoading={isLoading} FooterComponent={<WalletConnectButton />} />
    </WidgetConfigProvider>
  );
};
```

### makeTransfer

The core package performs EVM and Solana transfers by default (via plugins). Override with `makeTransfer`:

```ts
export type MakeTransferArgs = {
  amount: string;
  decimals: number;
  address: string;
  tokenAddress?: string;
  chain: Chains;
  evmChainId: number | null;
  isNativeEvmTokenTransfer: boolean;
  sourceAssetId: string;
  targetAssetId: string;
};
```

```tsx
<Widget
  makeTransfer={async (args) => {
    const hash = await sendTon(args.address, args.amount);
    return { hash, transactionLink: `https://tonviewer.com/transaction/${hash}` };
  }}
/>
```

`args.address` is the deposit address to send to. The second argument is the widget type (swap, deposit or withdraw), useful with account abstraction or analytics.

### Events (onMsg)

```tsx
<Widget
  onMsg={(msg) => {
    switch (msg.type) {
      case "on_select_token":
      case "on_change_deposit_type":
      case "on_tokens_modal_toggled":
        break;
      case "on_transfer_success":
        console.log(msg.hash);
        break;
      default:
        break;
    }
  }}
/>
```

Documented event types: `on_select_token`, `on_change_deposit_type`, `on_tokens_modal_toggled`, `on_transfer_success` (has `hash`). The docs say "for events of other widget types please refer to their `Props` type"; no full list is published.

## WidgetConfigProvider

Props: `config`, `theme`, `localisation`, `rpcs`, `balanceViaRpc` (the last two are only named in the README, with no documented shape).

### Core-only options (not standalone)

| Option              | Description                                                                                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `connectedWallets`  | Map of addresses keyed by chain, e.g. `{ default: '0x...', ton: 'UQ...' }`. Widget uses the selected token's chain key, falling back to `default`. Ignored in standalone.                                                       |
| `providers`         | Signing providers. Keys: `evm` (EIP-1193 provider or `() => Promise<provider>`), `sol` (`{ publicKey, signMessage, signTransaction }`), `stellar` (`{ publicKey, signMessage, signTransaction }`), `near` (`() => nearWallet`). |
| `plugins`           | One network plugin per chain family for native transfers: `{ evm, sol, stellar }`.                                                                                                                                              |
| `onWalletSignin`    | Triggered by the main action button. If missing, the button reads "Connect wallet" and is not clickable.                                                                                                                        |
| `onWalletSignout`   | Used to disconnect (e.g. incompatible-wallet modal). Some wallets do not support programmatic logout.                                                                                                                           |
| `showProfileButton` | Shows a profile button at the top that calls `onWalletSignin` / `onWalletSignout`.                                                                                                                                              |

Standalone sets `connectedWallets`, `providers`, `plugins`, `onWalletSignin`, `onWalletSignout` and `showProfileButton: true` automatically; do not pass them.

### Common options (core and standalone)

| Option                                                | Type                                          | Description                                                                                                                                                                         |
| ----------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiKey`                                              | `string`                                      | Widget Studio API key. Required per README.                                                                                                                                         |
| `appName`                                             | `string`                                      | Used in near-intents.org and theming examples. Not described further.                                                                                                               |
| `referral`                                            | `string`                                      | App name used as an alias for quotes. Optional.                                                                                                                                     |
| `enableAccountAbstraction`                            | `boolean`                                     | Allow deposit to / withdraw from your app's internal Intents account.                                                                                                               |
| `walletSupportedChains`                               | `Chains[]`                                    | Chains supported by the connected wallet(s). Inferred from address format if absent.                                                                                                |
| `sendAddress`                                         | `string`                                      | Fixed destination wallet. Default: source wallet address.                                                                                                                           |
| `slippageTolerance`                                   | `number`                                      | Basis points: `100` = 1%, `50` = 0.5%.                                                                                                                                              |
| `enableAutoTokensSwitching`                           | `boolean`                                     | Rotate source/target when the same token is picked on both sides.                                                                                                                   |
| `attachWalletAddressToQuote`                          | `boolean`                                     | Default off. Adds the active wallet address to the quote request's `connectedWallets` array.                                                                                        |
| `refetchQuoteInterval`                                | `number`                                      | Milliseconds between automatic quote refreshes.                                                                                                                                     |
| `allowedTokensList`                                   | `string[]`                                    | Asset IDs or symbols allowed on both sides.                                                                                                                                         |
| `allowedSourceTokensList` / `allowedTargetTokensList` | `string[]`                                    | Same, one side only.                                                                                                                                                                |
| `filterTokens`                                        | `(token) => boolean`                          | Exclude tokens from both lists.                                                                                                                                                     |
| `defaultSourceToken` / `defaultTargetToken`           | token or `null`                               | Preselected token; `null` leaves it unselected. Example shape: `{ symbol: 'USDC', blockchain: 'base' }`.                                                                            |
| `chainsOrder`                                         | `Chains[]`                                    | Display order, e.g. `['eth', 'btc', 'near']`.                                                                                                                                       |
| `topChainShortcuts`                                   | `(intentsAccountType) => readonly Chains[]`   | Four quick-access chains in the token modal. Hidden if filtered out by `allowed*ChainsList`.                                                                                        |
| `allowedChainsList`                                   | `Chains[]`                                    | e.g. `['base', 'eth', 'ton']`                                                                                                                                                       |
| `allowedSourceChainsList` / `allowedTargetChainsList` | `Chains[]`                                    | One side only.                                                                                                                                                                      |
| `chainsFilter`                                        | object                                        | `{ source: { external: 'wallet-supported', intents: 'none' }, target: { external: 'all', intents: 'none' } }`. Defaults usually suffice.                                            |
| `priorityAssets`                                      | array                                         | Order of zero-balance tokens. Items are `[chain, symbol]` tuples or asset IDs, mixable.                                                                                             |
| `fetchQuote`                                          | `(data, { signal }) => Promise<quote>`        | Override the default 1Click quote call, e.g. proxy via your backend.                                                                                                                |
| `fetchSourceTokens` / `fetchTargetTokens`             | `() => Promise<tokens>`                       | Custom token lists.                                                                                                                                                                 |
| `appFees`                                             | `{ recipient: string; fee: number }[]`        | `recipient` is an Intents account ID; `fee` in bps of amountIn (`100` = 1%).                                                                                                        |
| `alchemyApiKey`                                       | `string`                                      | Exclusive balance source on supported chains; also used as Solana RPC for deposits. Without it Solana falls back to `https://solana-rpc.publicnode.com`. Recommended in production. |
| `tonCenterApiKey`                                     | `string`                                      | TON balances.                                                                                                                                                                       |
| `hideSendAddress`                                     | `boolean`                                     | Hide send address.                                                                                                                                                                  |
| `hideTokenInputHeadings`                              | `boolean`                                     | Hide token input headings.                                                                                                                                                          |
| `themeParentElementSelector`                          | `string`                                      | Element holding CSS theme variables. Default `body`.                                                                                                                                |
| `lockSwapDirection`                                   | `boolean`                                     | Disable the swap-direction arrow.                                                                                                                                                   |
| `showTransactionHistory`                              | `boolean`                                     | Default off.                                                                                                                                                                        |
| `disabledInternalBalanceTokens`                       | list                                          | Exclude tokens from the internal balance list.                                                                                                                                      |
| `showConversionPreview`                               | `boolean`                                     | Live conversion preview on hover in token list.                                                                                                                                     |
| `extraQuoteParameters`                                | object                                        | Extra 1Click quote attributes: `virtualChainRecipient`, `virtualChainRefundRecipient`, `sessionId`, `customRecipientMsg`.                                                           |
| `confidentialMode`                                    | `'public' \| 'confidential' \| 'user-choice'` | Confidential intents behaviour.                                                                                                                                                     |
| `allowSwapWithExternalWallet`                         | `boolean`                                     | Toggle between connected-wallet swaps and external wallet via QR code.                                                                                                              |

`customRecipientMsg` is passed as the `ft_transfer_call` message when withdrawing to NEAR (otherwise `ft_transfer`). Experimental: requires NEP-141 tokens, sufficient `storage_deposit`, and a recipient implementing `ft_on_transfer`, or funds can be lost.

Chain IDs (README, `src/constants/chains.ts`):

| Family  | IDs                                                                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| EVM     | `eth` `base` `arb` `bsc` `pol` `op` `avax` `gnosis` `bera` `monad` `adi` `plasma` `scroll` `xlayer` `hood` `aurora`                 |
| Non-EVM | `near` `sol` `stellar` `ton` `btc` `sui` `xrp` `doge` `tron` `zec` `ltc` `cardano` `aleo` `bch` `dash` `starknet` `hypercore` `qtc` |

Full config type: `WidgetConfig` in `packages/intents-swap-widget/src/types/config.ts` of github.com/aurora-is-near/intents-swap-widget.

### Example

```tsx
import {
  type WidgetConfig,
  WidgetConfigProvider,
  Widget,
} from "@aurora-is-near/intents-swap-widget";

const config: WidgetConfig = {
  apiKey: "YOUR_STUDIO_API_KEY",
  allowedChainsList: ["eth", "base", "arb", "sol", "near"],
  allowedTokensList: ["USDC", "USDT", "ETH", "SOL"],
  appFees: [{ recipient: "your-app.near", fee: 20 }],
  slippageTolerance: 50,
};

export default function App() {
  return (
    <WidgetConfigProvider config={config}>
      <Widget />
    </WidgetConfigProvider>
  );
}
```

## Wallet connection (core package)

EVM:

```tsx
import { WidgetConfigProvider, Widget } from "@aurora-is-near/intents-swap-widget";
import { evm } from "@aurora-is-near/intents-swap-widget-evm";

export default function App() {
  const { address, connect, disconnect } = useYourEvmWallet();

  return (
    <WidgetConfigProvider
      config={{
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

Solana / Stellar / NEAR config fragments:

```tsx
import { sol } from "@aurora-is-near/intents-swap-widget-solana";
import { stellar } from "@aurora-is-near/intents-swap-widget-stellar";

const solanaConfig = {
  connectedWallets: { default: publicKey?.toBase58() },
  providers: { sol: { publicKey, signMessage, signTransaction } },
  plugins: { sol },
  onWalletSignin: connect,
  onWalletSignout: disconnect,
};

const stellarConfig = {
  connectedWallets: { default: stellarWallet.address },
  providers: {
    stellar: {
      publicKey: stellarWallet.address,
      signMessage: stellarWallet.signMessage,
      signTransaction: stellarWallet.signTransaction,
    },
  },
  plugins: { stellar },
};

const nearConfig = {
  connectedWallets: { default: nearWallet.accountId },
  providers: { near: () => nearWallet },
};
```

Multi-chain: pass all addresses (`default`, `sol`, `stellar`, `near`, `ton`) and all providers together; the widget picks by the selected token's chain.

Privy Solana wallets need an adapter returning `NonNullable<Providers['sol']>` (import `type Providers` from the core package): wrap `privyWallet.signMessage({ message })` returning `result.signature`, and `signTransaction` that serializes `Transaction` / `VersionedTransaction`, calls `privyWallet.signTransaction({ transaction })`, and deserializes `result.signedTransaction`. Full code is on the Wallet Connection page.

Standalone limitations: no TON wallets, wallet modals cannot be replaced, `connectedWallets` is ignored. Standalone extra exports: `AppKitProvider`, `useAppKitWallet()` (`{ address, isConnected, isConnecting, connect, disconnect }`), `useAppKitProviders()` (`{ evm, sol }`).

## Theming

Theme object (recommended). The Aurora theming page passes it inside `config`; the npm READMEs pass it as a separate `theme` prop of `WidgetConfigProvider`. The docs disagree; check the installed `WidgetConfig` type.

```tsx
<WidgetConfigProvider
  config={{
    appName: "My App",
    theme: {
      colorScheme: "dark",
      accentColor: "#0098EA",
      backgroundColor: "#1E2337",
    },
  }}
>
  <Widget />
</WidgetConfigProvider>
```

| Property          | Type                             | Description                                                        |
| ----------------- | -------------------------------- | ------------------------------------------------------------------ |
| `colorScheme`     | `'light' \| 'dark'`              | Overall scheme                                                     |
| `accentColor`     | `string`                         | Highlights, buttons, active states                                 |
| `backgroundColor` | `string`                         | Backgrounds, text, secondary elements (ignored with `bold` preset) |
| `successColor`    | `string`                         | Success messages                                                   |
| `warningColor`    | `string`                         | Warning messages                                                   |
| `errorColor`      | `string`                         | Error messages                                                     |
| `stylePreset`     | `'clean' \| 'bold'`              | How colours are applied                                            |
| `borderRadius`    | `'none' \| 'sm' \| 'md' \| 'lg'` | Radii                                                              |
| `showContainer`   | `true \| false`                  | Container around the widget                                        |

CSS variables (advanced): override `--sw-*` variables after importing styles. Full list in `packages/intents-swap-widget/src/theme.css`.

```css
@import "@aurora-is-near/intents-swap-widget/styles.css";

:root {
  --sw-gray-50: #ebedf5;
  --sw-gray-100: #b2b5c1;
  --sw-space-xs: 2px;
  --sw-space-s: 4px;
  --sw-radius-s: 4px;
  --sw-radius-m: 8px;
  --sw-font-sans: "Inter", sans-serif;
  --sw-font-mono: "JetBrains Mono", monospace;
}
```

Using widget Tailwind tokens in your own markup: add class `sw` to a wrapper and import `@aurora-is-near/intents-swap-widget/tailwind.css` instead of `styles.css`.

```tsx
<div className="sw">
  <h1 className="text-sw-gray-500">My Amazing Widget</h1>
  <Widget />
</div>
```

Style exports: `styles.css` (bundled), `tailwind.css` (Tailwind source), `theme.css` (variables only).

## Localisation

```tsx
<WidgetConfigProvider
  localisation={{
    "quote.result.maxSlippage.label": "MAX",
    "submit.active.swap": "Swap now",
  }}
>
  <WidgetSwap />
</WidgetConfigProvider>
```

All keys: `packages/intents-swap-widget/src/types/localisation.ts`.

## Subpath exports

| Import                                     | Contains                                                    |
| ------------------------------------------ | ----------------------------------------------------------- |
| `@aurora-is-near/intents-swap-widget`      | Everything, plus `Widget*` and `WidgetConfigProvider`       |
| `.../components`                           | Stateless UI kit                                            |
| `.../features`                             | Context-aware components (e.g. `SwapQuote`)                 |
| `.../hooks`                                | Logic without UI (e.g. `useTokens`)                         |
| `.../machine`                              | State machine and store                                     |
| `.../types`                                | `Token`, `Chains`, `Quote`, `WidgetConfig`, ...             |
| `.../ext`                                  | Optional integrations (e.g. `useAlchemyBalanceIntegration`) |
| `.../constants`, `.../utils`, `.../config` | Constants, helpers, config store                            |

## Troubleshooting

| Symptom                                                                                                        | Fix                                                                              |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `No EVM transfer configured` / `EVM transfers are not supported. Add the EVM plugin ...` (or Solana / Stellar) | Install the adapter and add it to `plugins`                                      |
| `... Add an EVM provider via the providers configuration property`                                             | Pass the signer in `providers`                                                   |
| Button says "Connect wallet" and is not clickable                                                              | Provide `onWalletSignin`                                                         |
| Balances load forever                                                                                          | Add `alchemyApiKey`; for TON add `tonCenterApiKey`. RPC calls are retried twice. |
| No styles / no paddings                                                                                        | Import `styles.css`; wrap global CSS reset in `@layer base { ... }`              |
| Duplicate `valtio`, `@reown/*`, `@solana/*`, `@noble/*`                                                        | Pin with `resolutions` (Yarn) or `overrides` (npm, bun)                          |
| `connectedWallets` ignored                                                                                     | Expected in standalone; use core                                                 |

Resolutions listed in the troubleshooting docs:

```json
"resolutions": {
  "valtio": "2.1.7",
  "valtio-fsm": "1.0.0",
  "@noble/curves": "^1.6.0",
  "@noble/hashes": "^1.5.0",
  "strip-ansi": "6.0.1",
  "@reown/appkit": "1.8.17",
  "@reown/appkit-common": "1.8.17",
  "@reown/appkit-controllers": "1.8.17",
  "@reown/appkit-pay": "1.8.17",
  "@reown/appkit-polyfills": "1.8.17",
  "@reown/appkit-scaffold-ui": "1.8.17",
  "@reown/appkit-ui": "1.8.17",
  "@reown/appkit-utils": "1.8.17",
  "@reown/appkit-wallet": "1.8.17",
  "@solana/addresses": "5.5.1",
  "@solana/codecs-core": "5.5.1",
  "@solana/errors": "5.5.1",
  "@solana/keys": "5.5.1"
}
```

Issues: https://github.com/aurora-is-near/intents-swap-widget/issues
