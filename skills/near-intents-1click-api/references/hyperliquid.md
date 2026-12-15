# Hyperliquid USDC

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/hyperliquid.md

Send USDC to Hyperliquid, or deposit USDC from Hyperliquid, with the standard quote → deposit → status flow.

Hyperliquid USDC asset id: `1cs_v1:hypercore:hip1:0x6d1e7cde53ba9467b783cb7c530ce054` (**8 decimals**).

## Send USDC to Hyperliquid

| Field              | Value                                                      |
| ------------------ | ---------------------------------------------------------- |
| `destinationAsset` | `1cs_v1:hypercore:hip1:0x6d1e7cde53ba9467b783cb7c530ce054` |
| `recipient`        | User's Hyperliquid EVM `0x` address                        |
| `recipientType`    | `DESTINATION_CHAIN`                                        |
| `swapType`         | `EXACT_INPUT` or `EXACT_OUTPUT`                            |

USDC is credited to the user's Hyperliquid **perps** balance. It does not arrive as HyperEVM ERC-20 or in
Hyperliquid spot.

```typescript
const quote = await fetch("https://1click.chaindefuser.com/v0/quote", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer YOUR_JWT_TOKEN" },
  body: JSON.stringify({
    dry: false,
    swapType: "EXACT_INPUT",
    slippageTolerance: 100,
    originAsset: "nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near",
    destinationAsset: "1cs_v1:hypercore:hip1:0x6d1e7cde53ba9467b783cb7c530ce054",
    amount: "5000000",
    depositType: "ORIGIN_CHAIN",
    recipient: "0xYOUR_HYPERLIQUID_ADDRESS",
    recipientType: "DESTINATION_CHAIN",
    refundTo: "0xYOUR_ETHEREUM_ADDRESS",
    refundType: "ORIGIN_CHAIN",
    deadline: "2026-12-31T00:00:00.000Z",
  }),
});
```

`5000000` = 5 USDT on Ethereum (6 decimals). Then send `quote.amountIn` to `quote.depositAddress` and track status.

## Deposit USDC from Hyperliquid

Same request with origin and destination swapped: `originAsset` = Hyperliquid USDC, `depositType: "ORIGIN_CHAIN"`,
`refundTo` = the user's Hyperliquid address, `refundType: "ORIGIN_CHAIN"`. Example `amount: "500000000"` = 5 USDC
(8 decimals) to Ethereum USDT `nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near`.

### Deposit fee and minimum

- A flat **0.2 USDC** is deducted from each USDC transfer to the deposit address (5 USDC arrives, so 4.8 USDC is
  credited to Intents and paid out). Send `quote.amountIn` and do **not** add 0.2 on top.
- Minimum deposit is **0.5 USDC**. Smaller amounts are not processed.
- Hyperliquid network/gas fees are paid on the transfer and are not part of these figures.

### Transfer methods

| Method                                                                                                               | Support                                                                         | What to send                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `sendAsset`                                                                                                          | Supported (spot or perp, the standard Send in the Hyperliquid app)              | `quote.amountIn`                                                                                                           |
| `spotSend`                                                                                                           | Supported (spot only)                                                           | `quote.amountIn`                                                                                                           |
| `usdSend`                                                                                                            | Partial (perp only). An extra **1 USDC** is deducted on top of the 0.2 USDC fee | `quote.amountIn` **+ 1 USDC**. Sending only `amountIn` (e.g. 10) credits 8.80 and can leave the quote `INCOMPLETE_DEPOSIT` |
| Bridge transfers to the deposit address (CCTP, native Arbitrum ↔ Hyperliquid bridge, similar) or any unlisted method | Unsupported, no guarantee of processing or crediting                            | -                                                                                                                          |
