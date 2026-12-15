# Status and Lifecycle

Source: https://docs.near-intents.org/api-reference/oneclick/check-swap-execution-status.md, https://docs.near-intents.org/api-reference/oneclick/submit-deposit-transaction-hash.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/making-a-request.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/sdk.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/going-live.md, https://docs.near-intents.org/api-reference/oneclick/request-a-swap-quote.md, https://docs.near-intents.org/api-reference/get-transactions.md

## Polling

```
GET https://1click.chaindefuser.com/v0/status?depositAddress=<addr>[&depositMemo=<memo>]
```

`depositMemo` is required when the quote included one. Poll until a terminal state (`SUCCESS`, `REFUNDED`,
`FAILED`). Allow up to 15 minutes for cross-chain processing. `404` `{ message }` means the deposit address is not
found.

## Status values

| Status               | Meaning                                                             |
| -------------------- | ------------------------------------------------------------------- |
| `PENDING_DEPOSIT`    | Awaiting the deposit                                                |
| `KNOWN_DEPOSIT_TX`   | Deposit transaction detected (e.g. after `POST /v0/deposit/submit`) |
| `PROCESSING`         | Swap being executed                                                 |
| `SUCCESS`            | Tokens delivered to the destination                                 |
| `INCOMPLETE_DEPOSIT` | Deposit below the required amount                                   |
| `REFUNDED`           | Swap failed, funds returned to the refund address                   |
| `FAILED`             | Swap encountered an error                                           |

Typical path: `PENDING_DEPOSIT` → `KNOWN_DEPOSIT_TX` → `PROCESSING` → `SUCCESS`. The account history endpoint
and the Explorer API use the same set without `KNOWN_DEPOSIT_TX`.

## Response (GetExecutionStatusResponse)

| Field           | Notes                                                           |
| --------------- | --------------------------------------------------------------- |
| `correlationId` | Tracing id                                                      |
| `quoteResponse` | The original QuoteResponse (including `signature`, `timestamp`) |
| `status`        | One of the values above                                         |
| `updatedAt`     | Last state change                                               |
| `swapDetails`   | See below                                                       |

### swapDetails (SwapDetails)

| Field                                                                 | Req | Description                                              |
| --------------------------------------------------------------------- | --- | -------------------------------------------------------- |
| `intentHashes`                                                        | yes | All intent hashes in the swap                            |
| `nearTxHashes`                                                        | yes | All NEAR transactions for the swap                       |
| `originChainTxHashes`                                                 | yes | `[{ hash, explorerUrl }]`                                |
| `destinationChainTxHashes`                                            | yes | `[{ hash, explorerUrl }]`                                |
| `amountIn` / `amountInFormatted` / `amountInUsd`                      | no  | Exact settled input                                      |
| `amountOut` / `amountOutFormatted` / `amountOutUsd`                   | no  | Exact settled output                                     |
| `slippage`                                                            | no  | Actual slippage (e.g. `50`)                              |
| `refundedAmount` / `refundedAmountFormatted` / `refundedAmountUsd`    | no  | Amount of `originAsset` returned to `refundTo`           |
| `refundReason`                                                        | no  | e.g. `PARTIAL_DEPOSIT`                                   |
| `depositedAmount` / `depositedAmountFormatted` / `depositedAmountUsd` | no  | Amount deposited on-chain                                |
| `withdrawFee`                                                         | no  | Destination-asset withdrawal fee, already in `amountOut` |
| `referral`                                                            | no  | Referral id                                              |

Known `refundReason` values (from the Explorer API spec): `AMOUNT_LESS_THAN_MIN_AMOUNT_OUT`,
`AMOUNT_MORE_THAN_BALANCE`, `INTENT_SUBMIT_FAILED`, `PARTIAL_DEPOSIT`, `CIRCUIT_BREAKER_BLOCKED`,
`FEE_ESTIMATION_FAILED`, `NO_LIQUIDITY`, `AMOUNT_LESS_THAN_MIN_WITHDRAWABLE`, `INSUFFICIENT_BALANCE`,
`REFUND_ADD_FAILED`, `UNKNOWN`.

## Deposit notification

`POST /v0/deposit/submit` `{ txHash, depositAddress, nearSenderAccount?, memo? }` is optional. It lets 1Click verify
the deposit early and returns the same shape as `/v0/status`.

## Deadlines

| Field                    | Where              | Meaning                                                                                                                                   |
| ------------------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `deadline`               | request (required) | When the user refund begins if the swap isn't completed. Must exceed deposit mining time (Bitcoin about 1 hour). Examples use now + 3 min |
| `quote.deadline`         | live response      | Deposit address becomes inactive. Funds sent after this may be lost                                                                       |
| `quote.timeWhenInactive` | live response      | Deposit address becomes cold, so processing slows                                                                                         |
| `quote.timeEstimate`     | response           | Seconds to execute after deposit confirmation                                                                                             |

Special cases: reusable deposit addresses must use exactly `2038-01-01T00:00:00.000Z`. `ANY_INPUT` checks the
deadline only at creation. Limit orders default to 7 days.

## Refunds

- Go to `refundTo` per `refundType`: `ORIGIN_CHAIN` (address on origin chain), `INTENTS` (Intents account),
  `CONFIDENTIAL_INTENTS` (Confidential Intents account, by signed transfer intent).
- Under-deposits: refunded by `deadline` (`EXACT_INPUT` below `amountIn`, `EXACT_OUTPUT` below `minAmountIn`, `FLEX_INPUT` below `minAmountIn`).
- Over-deposits: the swap proceeds and the excess is refunded after completion.
- `quote.refundFee` is the refund cost in origin-asset smallest units.
- `ANY_INPUT`: no refunds.

## Troubleshooting (from Going Live)

- Swap slow: check the origin-chain explorer for the deposit, verify the deposit address matches the quote, wait up
  to 15 minutes, and check `/v0/status`.
- Refunded/failed: verify you sent the exact quoted amount, check the refund address, check the destination address
  format, and request a new quote.
- Look up a deposit address on https://explorer.near-intents.org.
