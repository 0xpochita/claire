# Quote Request and Response (POST /v0/quote)

Source: https://docs.near-intents.org/api-reference/oneclick/request-a-swap-quote.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/making-a-request.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/swap-types.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/fee-config.md, https://1click.chaindefuser.com/docs/v0/openapi.yaml

`POST https://1click.chaindefuser.com/v0/quote` with header `Content-Type: application/json` and, optionally,
`X-API-Key: <partner JWT>` (or `Authorization: Bearer <partner JWT>`). Without auth, 25 bps are added to every
non-`ANY_INPUT` quote. `ANY_INPUT` requires an authorized partner.

## Request body (QuoteRequest)

| Field                         | Type      | Req | Description                                                                                                                                                                                                                 |
| ----------------------------- | --------- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dry`                         | boolean   | yes | `true` = simulate. The response then has **no** `depositAddress`, `timeWhenInactive` or `deadline`                                                                                                                          |
| `swapType`                    | enum      | yes | `EXACT_INPUT`, `EXACT_OUTPUT`, `FLEX_INPUT`, `ANY_INPUT` (see `swap-types.md`)                                                                                                                                              |
| `slippageTolerance`           | number    | yes | Basis points, `100` = 1%                                                                                                                                                                                                    |
| `originAsset`                 | string    | yes | Asset id from `/v0/tokens`. `1cs_v1:any` for `ANY_INPUT`                                                                                                                                                                    |
| `depositType`                 | enum      | yes | `ORIGIN_CHAIN` (address on origin chain), `INTENTS` (account in NEAR Intents), `CONFIDENTIAL_INTENTS` (account in Confidential Intents, fund only via signed transfer intent, direct token transfers not supported)         |
| `destinationAsset`            | string    | yes | Asset id. `1cs_v1:original` for reusable deposit addresses                                                                                                                                                                  |
| `amount`                      | string    | yes | Integer string in smallest units. Read as input or output per `swapType`. `"0.01"` is invalid. Use `"10000000000000000"` for 0.01 of an 18-decimal asset                                                                    |
| `refundTo`                    | string    | yes | Refund address                                                                                                                                                                                                              |
| `refundType`                  | enum      | yes | `ORIGIN_CHAIN` (refundTo on origin chain), `INTENTS` (refundTo Intents account), `CONFIDENTIAL_INTENTS` (refundTo Confidential Intents account, settled via signed transfer intent)                                         |
| `recipient`                   | string    | yes | Must match `recipientType` format. Destination routing metadata, when required, is encoded in the destination chain's address format                                                                                        |
| `recipientType`               | enum      | yes | `DESTINATION_CHAIN` (chain of `destinationAsset`), `INTENTS`, `CONFIDENTIAL_INTENTS`                                                                                                                                        |
| `deadline`                    | date-time | yes | ISO timestamp when the user refund begins if the swap isn't completed. Must exceed deposit mining time (Bitcoin can need about 1 hour)                                                                                      |
| `depositMode`                 | enum      | no  | `SIMPLE` (default) or `MEMO`. Most chains support only `SIMPLE`. Some (for example `stellar`) only `MEMO`, where `memo` is **required** with `depositAddress`                                                               |
| `confidentiality`             | enum      | no  | `public` (default), `basic`, `advanced`. Non-public requests Confidential Intents handling                                                                                                                                  |
| `appFees`                     | array     | no  | `[{ recipient: string, fee: number }]`. `fee` is integer bps of `amountIn`. See `fee-config.md`                                                                                                                             |
| `referral`                    | string    | no  | Channel id (e.g. `ledger`). Lowercase letters and digits, optionally joined by single `-`, `_` or `.`, up to 57 chars                                                                                                       |
| `quoteWaitingTimeMs`          | number    | no  | Time to wait for relay quotes. Default `0` (fastest quote). Fee-aggregation guide suggests 5000-10000 ms (3-4 s often enough)                                                                                               |
| `insured`                     | boolean   | no  | Default `false`. `true` adds a 0.02% (2 bps) insurance fee on top of other fees                                                                                                                                             |
| `rebates`                     | array     | no  | Up to 3 `{ recipient, share }` entries. `recipient` is a Confidential Intents account. `share` is a percent (0-100). Shares must add up to 100                                                                              |
| `connectedWallets`            | string[]  | no  | Addresses of connected wallets                                                                                                                                                                                              |
| `sessionId`                   | string    | no  | Unique client session identifier                                                                                                                                                                                            |
| `virtualChainRecipient`       | string    | no  | EVM address of a transfer recipient in a virtual chain                                                                                                                                                                      |
| `virtualChainRefundRecipient` | string    | no  | EVM address of a refund recipient in a virtual chain                                                                                                                                                                        |
| `customRecipientMsg`          | string    | no  | **Highly experimental.** Message for `ft_transfer_call` when withdrawing to NEAR (otherwise `ft_transfer`). Funds are lost with non-NEP-141 tokens, insufficient `storage_deposit`, or a recipient without `ft_on_transfer` |

Constraints from the guides:

- `depositType` accepts only `ORIGIN_CHAIN`, `INTENTS` and `CONFIDENTIAL_INTENTS`. `DESTINATION_CHAIN` is a `recipientType` value.
- `FLEX_INPUT` does not support `CONFIDENTIAL_INTENTS`.
- `ANY_INPUT` requires `depositType` `INTENTS` or `CONFIDENTIAL_INTENTS`, `originAsset: "1cs_v1:any"` and `amount: "0"`.
  Public `ANY_INPUT` requests cannot contain `appFees`.
- Combined fees (yours plus 1Click's) cannot exceed 500 bps.

## Response body (QuoteResponse)

| Field           | Req | Description                                                                                               |
| --------------- | --- | --------------------------------------------------------------------------------------------------------- |
| `correlationId` | yes | Request tracing id                                                                                        |
| `timestamp`     | yes | ISO timestamp used to derive the deposit address (part of the signed message)                             |
| `signature`     | yes | 1Click signature confirming the quote for that deposit address. Save it with the whole quote for disputes |
| `quoteRequest`  | yes | Echo of your request                                                                                      |
| `quote`         | yes | `Quote` object below                                                                                      |

### Quote

| Field                         | Req       | Description                                                                                                                                                                                        |
| ----------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `depositAddress`              | live only | `ORIGIN_CHAIN`: address on the origin chain. `INTENTS`: deposit address inside NEAR Intents. `CONFIDENTIAL_INTENTS`: Confidential Intents account id, fund by signed transfer intent only          |
| `depositMemo`                 | no        | Memo that some deposit addresses **require**                                                                                                                                                       |
| `chainDepositAddresses`       | no        | `[{ blockchain, address, memo? }]`. Only for public `ANY_INPUT` quotes (`depositType` `INTENTS`). Each entry forwards to the Intents account in `depositAddress`. Not on the confidential rail yet |
| `amountIn`                    | yes       | Origin-asset amount to send (smallest units)                                                                                                                                                       |
| `amountInFormatted`           | yes       | Human-readable                                                                                                                                                                                     |
| `amountInUsd`                 | yes       | USD equivalent                                                                                                                                                                                     |
| `minAmountIn`                 | yes       | Minimum origin amount used for the swap                                                                                                                                                            |
| `amountOut`                   | yes       | Destination amount (smallest units)                                                                                                                                                                |
| `amountOutFormatted`          | yes       | Human-readable                                                                                                                                                                                     |
| `amountOutUsd`                | yes       | USD equivalent                                                                                                                                                                                     |
| `minAmountOut`                | yes       | Minimum output after slippage                                                                                                                                                                      |
| `deadline`                    | live only | Time when the deposit address becomes inactive and funds may be lost                                                                                                                               |
| `timeWhenInactive`            | live only | Time when the deposit address becomes cold, so processing takes longer                                                                                                                             |
| `timeEstimate`                | yes       | Seconds to execute after deposit confirmation                                                                                                                                                      |
| `virtualChainRecipient`       | no        | Echo                                                                                                                                                                                               |
| `virtualChainRefundRecipient` | no        | Echo                                                                                                                                                                                               |
| `customRecipientMsg`          | no        | Echo (experimental)                                                                                                                                                                                |
| `refundFee`                   | no        | Refund cost in smallest units of the origin asset                                                                                                                                                  |
| `withdrawFee`                 | no        | Withdrawal cost in smallest units of the destination asset. Already deducted from `amountOut`                                                                                                      |

`chainDepositAddresses[].blockchain` uses the same enum as `/v0/tokens` `blockchain`. `memo` is required on chains
that need it (e.g. Stellar, XRP, TON).

## Example (live EXACT_INPUT)

```json
{
  "dry": false,
  "swapType": "EXACT_INPUT",
  "slippageTolerance": 100,
  "originAsset": "nep141:wrap.near",
  "depositType": "ORIGIN_CHAIN",
  "destinationAsset": "nep141:arb-0x912ce59144191c1204e64559fe8253a0e49e6548.omft.near",
  "amount": "100000000000000000000000",
  "recipient": "0xYourArbitrumAddress",
  "recipientType": "DESTINATION_CHAIN",
  "refundTo": "your-account.near",
  "refundType": "ORIGIN_CHAIN",
  "deadline": "2025-01-01T00:00:00.000Z"
}
```

## Errors

- `400` `{ "message": "..." }`: invalid input.
- The guides also say quotes below per-chain minimums (https://docs.near-intents.org/resources/swap-limits.md) are
  rejected, and the Earn page says a quote may return `No liquidity available` or reject an unsupported delivery
  mode. The docs do not give the HTTP status for these.
- `401`: API key or JWT invalid.

## Dry vs live

|                                                  | `dry: true`      | `dry: false`                                                            |
| ------------------------------------------------ | ---------------- | ----------------------------------------------------------------------- |
| Pricing (`amountIn/Out`, mins, USD)              | yes              | yes                                                                     |
| `depositAddress`, `deadline`, `timeWhenInactive` | no               | yes                                                                     |
| `signature`, `timestamp`                         | yes (verifiable) | yes (signed payload also covers execution fields like `depositAddress`) |
| Starts a swap                                    | no               | yes, once funds arrive                                                  |

Use dry quotes for price previews and input validation. Request a live quote only when the user commits.
