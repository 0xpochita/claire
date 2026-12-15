# 1Click SDKs

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/sdk.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/verify-quote-signature.md, https://docs.near-intents.org/api-reference/user-auth/authenticate-user-with-signed-data.md

| Language   | Package                                           | Repo                                                        |
| ---------- | ------------------------------------------------- | ----------------------------------------------------------- |
| TypeScript | `@defuse-protocol/one-click-sdk-typescript` (npm) | https://github.com/defuse-protocol/one-click-sdk-typescript |
| Go         | `github.com/defuse-protocol/one-click-sdk-go`     | https://github.com/defuse-protocol/one-click-sdk-go         |
| Rust       | `one-click-sdk-rs` (clone, path dependency)       | https://github.com/defuse-protocol/one-click-sdk-rs         |

No testnet exists, so test with small amounts. A JWT avoids the extra 0.25% unauthenticated fee.

## Install

```bash
npm install @defuse-protocol/one-click-sdk-typescript
go get github.com/defuse-protocol/one-click-sdk-go
git clone https://github.com/defuse-protocol/one-click-sdk-rs.git
```

Rust: add `one-click-sdk-rs = { path = "./one-click-sdk-rs" }` under `[dependencies]`.

## TypeScript

```typescript
import { OpenAPI, OneClickService, QuoteRequest } from "@defuse-protocol/one-click-sdk-typescript";

OpenAPI.BASE = "https://1click.chaindefuser.com";
OpenAPI.TOKEN = process.env.ONECLICK_JWT!;

const tokens = await OneClickService.getTokens();

const quoteRequest: QuoteRequest = {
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
};

const quote = await OneClickService.getQuote(quoteRequest);

await OneClickService.submitDepositTx({
  depositAddress: quote.quote.depositAddress!,
  txHash: "0xYourTransactionHash",
});

const status = await OneClickService.getExecutionStatus(quote.quote.depositAddress!);
console.log(status.status);
```

- `OpenAPI.BASE` defaults to `https://1click.chaindefuser.com`.
- The SDK page says `OpenAPI.TOKEN` is "Required for getQuote, submitDepositTx, and getExecutionStatus".
  `getTokens` needs no auth.
- Save `quote.quote.depositAddress` and `quote.quote.depositMemo` (if present).
- Poll until `SUCCESS`, `REFUNDED` or `FAILED`.

Other TypeScript exports used in the docs:

- `verifyQuoteSignature(quoteResponse)` (version 0.1.24 or later). See `authentication-and-signatures.md`.
- `UserAuthService.authenticate({ signedData })` for User-Session tokens. Build `signedData` with
  `@defuse-protocol/intents-sdk` (`IntentsSDK`, `createIntentSignerNEP413`, `createIntentSignerViem`,
  `VersionedNonceBuilder`). See `confidential-swaps.md` and the `near-intents-devkit` skill.

## Go

```go
configuration := openapiclient.NewConfiguration()
apiClient := openapiclient.NewAPIClient(configuration)
authCtx := context.WithValue(context.Background(), openapiclient.ContextAccessToken, "YOUR_JWT_TOKEN")

tokens, _, err := apiClient.OneClickAPI.GetTokens(context.Background()).Execute()

quoteRequest := *openapiclient.NewQuoteRequest(
  false,
  "EXACT_INPUT",
  float32(100),
  "nep141:arb-0xaf88d065e77c8cc2239327c5edb3a432268e5831.omft.near",
  "ORIGIN_CHAIN",
  "nep141:sol-5ce3bf3a31af18be40ba30f721101b4341690186.omft.near",
  "1000000",
  "0xYourArbitrumAddress",
  "ORIGIN_CHAIN",
  "YourSolanaAddress",
  "DESTINATION_CHAIN",
  time.Now().Add(3*time.Minute),
)
quote, _, err := apiClient.OneClickAPI.GetQuote(authCtx).QuoteRequest(quoteRequest).Execute()

submitRequest := *openapiclient.NewSubmitDepositTxRequest("0xYourTransactionHash", *quote.Quote.DepositAddress)
_, _, err = apiClient.OneClickAPI.SubmitDepositTx(authCtx).SubmitDepositTxRequest(submitRequest).Execute()

status, _, err := apiClient.OneClickAPI.GetExecutionStatus(authCtx).DepositAddress(*quote.Quote.DepositAddress).Execute()
fmt.Println(*status.Status)
```

`NewQuoteRequest` positional order: dry, swapType, slippageTolerance, originAsset, depositType, destinationAsset,
amount, refundTo, refundType, recipient, recipientType, deadline. Imports used: `context`, `fmt`, `os`, `time`,
`openapiclient "github.com/defuse-protocol/one-click-sdk-go"`.

## Rust

```rust
use one_click_sdk_rs::apis::configuration::Configuration;
use one_click_sdk_rs::apis::one_click_api;
use one_click_sdk_rs::models::{DepositType, QuoteRequest, RecipientType, RefundType, SubmitDepositTxRequest, SwapType};

let config = Configuration {
    bearer_access_token: Some("YOUR_JWT_TOKEN".to_string()),
    ..Default::default()
};

let tokens = one_click_api::get_tokens(&config).await?;

let quote_request = QuoteRequest::new(
    false,
    SwapType::ExactInput,
    100.0,
    "nep141:arb-0xaf88d065e77c8cc2239327c5edb3a432268e5831.omft.near".to_string(),
    DepositType::OriginChain,
    "nep141:sol-5ce3bf3a31af18be40ba30f721101b4341690186.omft.near".to_string(),
    "1000000".to_string(),
    "0xYourArbitrumAddress".to_string(),
    RefundType::OriginChain,
    "YourSolanaAddress".to_string(),
    RecipientType::DestinationChain,
    "2025-12-31T23:59:59Z".to_string(),
);
let quote = one_click_api::get_quote(&config, quote_request).await?;

let submit_request = SubmitDepositTxRequest::new(
    "0xYourTransactionHash".to_string(),
    quote.quote.deposit_address.clone().unwrap_or_default(),
);
one_click_api::submit_deposit_tx(&config, submit_request).await?;

let status = one_click_api::get_execution_status(
    &config,
    quote.quote.deposit_address.as_deref().unwrap_or_default(),
).await?;
```

`base_path` defaults to `https://1click.chaindefuser.com`. `get_tokens` needs no auth.
