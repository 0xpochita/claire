# Swap Types

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/swap-types.md, https://docs.near-intents.org/api-reference/oneclick/request-a-swap-quote.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/fee-config.md

`swapType` sets how `amount` is read and how deposits are handled. `slippageTolerance` is in basis points
(`100` = 1%) for every type.

| Type           | Fixes                        | `amount`        | Slippage side           | Refund behaviour                                                                                                                         |
| -------------- | ---------------------------- | --------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `EXACT_INPUT`  | Input amount                 | Exact input     | Output (`minAmountOut`) | Below `amountIn` is refunded by `deadline`. Above `amountIn`, the swap proceeds and the excess is refunded to `refundTo`                 |
| `EXACT_OUTPUT` | Output amount                | Exact output    | Input                   | Below `minAmountIn` is refunded by `deadline`. Above `amountIn`, the swap proceeds and the excess is refunded                            |
| `FLEX_INPUT`   | Asset, approximate amount    | Reference input | Both sides              | At or above `minAmountIn`, swapped (no upper cap). Below `minAmountIn`, refunded after `deadline` if the total stays under `minAmountIn` |
| `ANY_INPUT`    | Destination + recipient only | `"0"`           | Applied at sweep time   | No refunds. Failed swaps retry every 5 minutes                                                                                           |

## EXACT_INPUT

```json
{
  "dry": false,
  "swapType": "EXACT_INPUT",
  "slippageTolerance": 100,
  "originAsset": "nep141:wrap.near",
  "depositType": "INTENTS",
  "destinationAsset": "nep141:usdt.tether-token.near",
  "amount": "1000000000000000000000000",
  "recipient": "user.near",
  "recipientType": "INTENTS",
  "refundTo": "user.near",
  "refundType": "INTENTS",
  "deadline": "2025-01-01T00:00:00.000Z"
}
```

`amount` is 1 NEAR in yoctoNEAR. The response returns `amountIn: "1000000000000000000000000"` and
`amountOut: "10000000"`, which is the output for sending exactly `amount`.

## EXACT_OUTPUT

Same request with `"swapType": "EXACT_OUTPUT"` and `"amount": "10000000"` (10 USDT to receive). The response
returns `amountIn` (input to send, slippage buffer included) and `minAmountIn` (minimum actually needed).
`amountIn` exceeds `minAmountIn` by roughly the slippage. This is an execution buffer, not a worse price. Unused
input is refunded to `refundTo` after the swap.

## FLEX_INPUT

For a known `originAsset` through one deposit address when the exact amount is unknown at quote time (for example,
sweeping a wallet whose balance is still settling). Slippage applies to both sides, so the quote is a band:

```json
{
  "amountIn": "1000000000000000000000000",
  "minAmountIn": "990000000000000000000000",
  "amountOut": "10000000",
  "minAmountOut": "9900000"
}
```

For the quote above (1 NEAR → about 10 USDT, 1% slippage): a deposit of 0.99 NEAR or more is swapped for at least
9.9 USDT. A deposit above 1 NEAR is still swapped, because the quote is not a cap. A deposit below 0.99 NEAR is
refunded after the deadline as long as the total received stays under `minAmountIn`. Swaps are processed as long as
`minAmountOut` is met. `CONFIDENTIAL_INTENTS` is **not** supported for `FLEX_INPUT`.

## ANY_INPUT

A standing deposit-and-sweep account. Only `destinationAsset` and `recipient` are fixed.

```json
{
  "dry": false,
  "swapType": "ANY_INPUT",
  "slippageTolerance": 100,
  "originAsset": "1cs_v1:any",
  "depositType": "INTENTS",
  "destinationAsset": "nep141:usdt.tether-token.near",
  "amount": "0",
  "recipient": "user.near",
  "recipientType": "INTENTS",
  "refundTo": "user.near",
  "refundType": "INTENTS",
  "deadline": "2025-01-01T00:00:00.000Z"
}
```

- Deposits in any supported token accumulate in an Intents account. `depositType` must be `INTENTS` or `CONFIDENTIAL_INTENTS`.
- The balance is periodically converted to `destinationAsset` and withdrawn to `recipient` once the pool clears **$1,000 USD**.
- Each conversion is quoted at sweep time, so there is no fixed rate at creation.
- `deadline` is checked only at creation. The collector then runs **indefinitely**.
- **No refunds.** Failed swaps retry every 5 minutes. Set `refundTo` to an address you control.
- **Authorized partners only.** Requests without a valid partner are rejected. Access is through
  https://partners.near-intents.org/. Public `ANY_INPUT` quote requests cannot contain `appFees`.
- Main use is fee aggregation (`fee-config.md`). Track sweeps with `GET /v0/any-input/withdrawals`.
- Variant: `destinationAsset: "1cs_v1:original"` creates a reusable deposit address where the user receives the coin
  they sent (`reusable-deposit-addresses.md`). Read `chainDepositAddresses` for per-chain addresses.

## Fees by swap type

Fees are always taken in the input token (`p = fee_bps / 10000`, combined fee):

- `EXACT_INPUT`: `net_in = amount_in * (1 - p)`. Output is priced from `net_in`.
- `EXACT_OUTPUT`: `gross_in = ceil(required_input * 10000 / (10000 - fee_bps))`. Example: 500,000 at 100 bps gives 505,051.
- `FLEX_INPUT`: like `EXACT_INPUT`, applied to the actual deposit.

## Limit orders

`swapView.swapType` on a limit order is `EXACT_INPUT` for `SELL` and `EXACT_OUTPUT` for `BUY` (`limit-orders.md`).
