# Choosing an SDK: React Widget vs Intents SDK vs 1Click Swap SDK

Source: https://docs.near-intents.org/integration/devkit/react-widget.md, https://docs.near-intents.org/integration/devkit/intents-sdk.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/sdk.md, npm READMEs of `@aurora-is-near/intents-swap-widget` and `@defuse-protocol/intents-sdk` (fetched 2026-12)

## Decision table

| Need                                                                                               | Use                                                                                                                                        | Package                                                     |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Swap UI in a React app with minimal code                                                           | React widget, standalone                                                                                                                   | `@aurora-is-near/intents-swap-widget-standalone`            |
| Swap UI in a React app that already connects wallets, or needs TON                                 | React widget, core + chain plugins                                                                                                         | `@aurora-is-near/intents-swap-widget`                       |
| Swap UI in a non-React site                                                                        | Widget iframe from Widget Studio                                                                                                           | none                                                        |
| Programmatic cross-chain swap from any chain via a deposit address (backend, bot, custom UI)       | 1Click Swap SDK                                                                                                                            | `@defuse-protocol/one-click-sdk-typescript` (also Go, Rust) |
| Withdraw funds already inside NEAR Intents to an external chain                                    | Intents SDK `processWithdrawal`                                                                                                            | `@defuse-protocol/intents-sdk`                              |
| Sign and publish raw intents (`transfer`, custom batches, atomic multi-intent), nonce invalidation | Intents SDK `signAndSendIntent`                                                                                                            | `@defuse-protocol/intents-sdk`                              |
| Deposit into NEAR Intents                                                                          | Neither SDK. The Intents SDK does not implement deposits; use bridge interfaces directly, or let 1Click handle deposits as part of a swap. |                                                             |

The near-intents.org Intents SDK page warns that it is low-level and points to the 1Click Swap API "for a higher-level API focused on cross-chain swaps".

## Comparison

|                     | React widget                                                                                                               | 1Click Swap SDK                                                                                            | Intents SDK                                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Layer               | UI                                                                                                                         | REST client generated for the 1Click Swap API                                                              | Protocol client (relayer, bridges)                                                                                                                     |
| Languages           | React (TS/JS)                                                                                                              | TypeScript, Go, Rust                                                                                       | TypeScript                                                                                                                                             |
| Auth                | Widget Studio `apiKey` (not secret)                                                                                        | JWT bearer token via `OpenAPI.TOKEN`; without it an extra 0.25% fee applies                                | None to the relayer; requires an intent signer (user/account key)                                                                                      |
| Who signs           | User's wallet via `providers`/plugins or built-in modal                                                                    | Nobody signs intents; user sends a plain transfer to `depositAddress`                                      | Your code: NEP-413 (NEAR key or wallet), ERC-191 (Viem)                                                                                                |
| Funds start         | User's wallet on any supported chain                                                                                       | Any supported chain                                                                                        | Already inside NEAR Intents (`intents.near` balance)                                                                                                   |
| Core flow           | quote -> deposit address -> user transfer -> poll status (handled by widget)                                               | `getQuote` -> send to `depositAddress` -> optional `submitDepositTx` -> poll `getExecutionStatus`          | `estimateWithdrawalFee` -> `signAndSendWithdrawalIntent` -> `waitForIntentSettlement` -> `waitForWithdrawalCompletion`, or `processWithdrawal` for all |
| Statuses            | `onMsg` events (`on_transfer_success`)                                                                                     | `PENDING_DEPOSIT`, `KNOWN_DEPOSIT_TX`, `PROCESSING`, `SUCCESS`, `INCOMPLETE_DEPOSIT`, `REFUNDED`, `FAILED` | `PENDING`, `TX_BROADCASTED`, `SETTLED`, `NOT_FOUND_OR_NOT_VALID`                                                                                       |
| Fees for integrator | `appFees` (bps) or per API key in Studio                                                                                   | Covered in near-intents-1click-api                                                                         | `referral` code                                                                                                                                        |
| Testnet             | None. "There is no testnet version of NEAR Intents" (1Click SDK page); this applies to all three. Test with small amounts. |                                                                                                            |                                                                                                                                                        |

## 1Click Swap SDK summary

Covered in depth by the near-intents-1click-api skill. Essentials from the SDK page:

```bash
npm install @defuse-protocol/one-click-sdk-typescript
```

```typescript
import { OpenAPI, OneClickService, QuoteRequest } from "@defuse-protocol/one-click-sdk-typescript";

OpenAPI.BASE = "https://1click.chaindefuser.com";
OpenAPI.TOKEN = "YOUR_JWT_TOKEN";

const quote = await OneClickService.getQuote({
  dry: false,
  swapType: QuoteRequest.swapType.EXACT_INPUT,
  slippageTolerance: 100,
  originAsset: "nep141:arb-0xaf88d065e77c8cc2239327c5edb3a432268e5831.omft.near",
  depositType: QuoteRequest.depositType.ORIGIN_CHAIN,
  destinationAsset: "nep141:sol-5ce3bf3a31af18be40ba30f721101b4341690186.omft.near",
  amount: "1000000",
  refundTo: "0xYourArbitrumAddress",
  refundType: QuoteRequest.refundType.ORIGIN_CHAIN,
  recipient: "YourSolanaAddress",
  recipientType: QuoteRequest.recipientType.DESTINATION_CHAIN,
  deadline: new Date(Date.now() + 3 * 60 * 1000).toISOString(),
});

const status = await OneClickService.getExecutionStatus(quote.quote.depositAddress!);
```

`OpenAPI.TOKEN` is required for `getQuote`, `submitDepositTx` and `getExecutionStatus`; `getTokens` needs no auth. Other repos: `github.com/defuse-protocol/one-click-sdk-go`, `github.com/defuse-protocol/one-click-sdk-rs`.

## Key differences to keep straight

- Amount types: 1Click uses decimal strings in smallest units (`'1000000'`); Intents SDK withdrawals use `bigint` (`1000000n`); raw `transfer` intents use strings in `tokens`.
- Asset IDs share the `nep141:` / `nep245:` format across all three.
- The widget calls a quote endpoint by default (the docs say 1Click quote endpoint; the README says Aurora Intents API, 1Click-compatible). Override with `fetchQuote` to proxy through your backend.
- Combining: a 1Click swap can deliver into a NEAR Intents account (`recipientType: INTENTS`, see near-intents-1click-api), after which the Intents SDK can transfer or withdraw from that account with the account's signer.
