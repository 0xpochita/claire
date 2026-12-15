# Fee Configuration

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/fee-config.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/fee-config/stablecoin-fee-assets.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/authentication.md, https://docs.near-intents.org/api-reference/oneclick/request-a-swap-quote.md, https://docs.near-intents.org/api-reference/oneclick/get-any_input-withdrawals.md

Covers distribution-channel fees (fees you collect) on 1Click. For all platform fees (protocol and API) see
https://docs.near-intents.org/resources/fees.md and the `near-intents` skill.

## appFees parameter

```json
"appFees": [{ "recipient": "your-fee-wallet.near", "fee": 50 }]
```

| Field       | Type   | Description                                                                                                                                                               |
| ----------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `recipient` | string | Fee-config guide: any NEAR-supported address (named like `alice.near`, implicit, or EVM-like). OpenAPI: "Account ID within Intents to which this fee will be transferred" |
| `fee`       | number | **Integer** bps of `amountIn`, charged from the input token. `100` = 1.00%, `50` = 0.5%                                                                                   |

- `percentage = fee / 10000`.
- The combined total (yours plus 1Click's) cannot exceed **500 bps**. Example: 480 bps without an API key is
  rejected (480 + 25 = 505).
- Public `ANY_INPUT` quotes cannot include `appFees`. Put `appFees` on the user-facing quotes that pay into the
  aggregation address.
- Limit orders accept `appFees` on create. They are included in the limit price and deducted from input.

## What gets charged

| Case                                | 1Click share                                             | Your share                | Charged total                         |
| ----------------------------------- | -------------------------------------------------------- | ------------------------- | ------------------------------------- |
| API key, no `appFees` (or `fee: 0`) | 20 bps (1 bp on stablecoin / same-asset routes)          | 0                         | 20 (or 1)                             |
| API key with `appFees`              | half of `fee`, minimum 20 (1 on stablecoin / same-asset) | half of `fee`, rounded up | your half + max(1Click half, minimum) |
| No API key                          | 25 bps added on top                                      | full `fee`                | `fee` + 25                            |

Worked examples (API key, normal route):

- `fee: 5` gives you 3 (half rounded up). 1Click's half would be 3, so 20 is taken. Charged **23**.
- `fee: 21` gives you 11. 1Click's half would be 11, so 20 is taken. Charged **31**.
- `fee: 40` gives 20 and 20. Charged **40**.
- Any `fee` below 40 is charged as your half plus 20.

Without an API key: `fee: 50` gives 50 to you plus 25 to 1Click, charged **75**. `fee: 5` is charged **30**.

Unauthenticated requests pay the extra 25 bps on every non-`ANY_INPUT` quote. Better fee sharing and custom terms
are available through https://partners.near-intents.org/. `insured: true` adds a further 2 bps.

## How fees are applied (combined bps `p = fee / 10000`)

- `EXACT_INPUT`: `net_in = amount_in * (1 - p)`. Output is quoted from `net_in`, and `fee_amount = amount_in - net_in`.
  Example: 1,000,000 at 100 bps gives `net_in` 990,000 and a fee of 10,000 input units.
- `EXACT_OUTPUT`: `gross_in = ceil(required_input × 10000 / (10000 - fee_bps))`, `fee_amount = gross_in - required_input`.
  If the user deposits more than `gross_in`, fees are taken from the actual `amount_in`. Example: 500,000 at 100 bps
  gives `gross_in` 505,051 and a fee of 5,051.
- `FLEX_INPUT`: like `EXACT_INPUT`, applied to the actual deposit. A smaller deposit within the band pays a proportionally smaller fee.

## Fee aggregation with ANY_INPUT

Collect fees paid in many tokens into one asset, with automatic withdrawal.

- Deposits in any supported token go to one `depositAddress` and accumulate.
- A background job swaps to `destinationAsset` and withdraws to `recipient` once the pool reaches **$1,000 USD**.
- `deadline` is checked only at creation. The quote runs indefinitely.
- Failed swaps retry every 5 minutes. **No refunds**, so set `refundTo` to an address you control.
- Requires partner auth (`Authorization: Bearer YOUR_JWT_TOKEN` in the guide) and an authorized partner.

Step 1: create the ANY_INPUT quote.

```json
{
  "dry": false,
  "swapType": "ANY_INPUT",
  "slippageTolerance": 0,
  "originAsset": "1cs_v1:any",
  "depositType": "INTENTS",
  "destinationAsset": "nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near",
  "amount": "0",
  "refundTo": "your-wallet.near",
  "refundType": "INTENTS",
  "recipient": "0x1ddA60d784483FBB54304c68830d42A706327C6d",
  "recipientType": "DESTINATION_CHAIN",
  "deadline": "2025-01-01T00:00:00.000Z",
  "referral": "YOUR_REFERRAL",
  "quoteWaitingTimeMs": 10000
}
```

`recipientType` is `DESTINATION_CHAIN` or `INTENTS`. A `quoteWaitingTimeMs` of 5000-10000 is suggested, and
3-4 s is often enough.

Step 2: use the returned `depositAddress` as `appFees[].recipient` in your user quotes.

Step 3: track withdrawals.

```
GET /v0/any-input/withdrawals?depositAddress=YOUR_DEPOSIT_ADDRESS
```

Query: `depositAddress` (required), `depositMemo`, `timestampFrom` (ISO), `page` (default 1), `limit` (max and
default 50), `sortOrder` (`asc` or `desc`, default `desc`, by `timestamp`).

```json
{
  "recipient": "0x88b9da55b59a59751424b357cf8aea239770944c",
  "affiliateRecipient": "2fd5aba4dc4729dcaec040242fc3b0b1faf8c81f74831c7c7843c6a96ad28add",
  "asset": "nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near",
  "withdrawals": [
    {
      "status": "SUCCESS",
      "amountOut": "140735",
      "amountOutFormatted": "0.140735",
      "amountOutUsd": "0.140693483175",
      "withdrawFee": "2400",
      "withdrawFeeFormatted": "0.0024",
      "withdrawFeeUsd": "0.0023992919999999995",
      "timestamp": "2025-10-07T10:16:19.702Z",
      "hash": "0xcc005d3e3340c61b1240905c4e383d8b8ecb114a827bef3e0394293997406621"
    }
  ]
}
```

`recipient` is where fees are withdrawn. `affiliateRecipient` is the internal id of the fee-collection deposit
address. `asset` is the `destinationAsset`. Withdrawal `status` is `SUCCESS` or `FAILED`. The Explorer API endpoint
`GET /api/v0/partner-any-quotes` lists a partner's ANY_INPUT quotes (`explorer-api.md`).

## Stablecoin fee assets (1 bp minimum)

A route gets the 1 bp minimum only when **both** `originAsset` and `destinationAsset` are in these lists. Cross
pairs count (e.g. USDC → USDT). The list may change without notice.

USDC:

| Chain        | assetId                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| NEAR         | `nep141:17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1`            |
| Arbitrum     | `nep141:arb-0xaf88d065e77c8cc2239327c5edb3a432268e5831.omft.near`                    |
| Ethereum     | `nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omft.near`                    |
| Base         | `nep141:base-0x833589fcd6edb6e08f4c7c32d4f71b54bda02913.omft.near`                   |
| Solana       | `nep141:sol-5ce3bf3a31af18be40ba30f721101b4341690186.omft.near`                      |
| Gnosis       | `nep141:gnosis-0x2a22f9c3b484c3629090feed35f17ff8f88f76f0.omft.near`                 |
| Polygon      | `nep141:pol-0x3c499c542cef5e3811e1192ce70d8cc03d5c3359.omdep.near`                   |
| BSC          | `nep141:bnb-0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d.omdep.near`                   |
| Optimism     | `nep245:v2_1.omni.hot.tg:10_A2ewyUyDp6qsue1jqZsGypkCxRJ`                             |
| Avalanche    | `nep141:avax-0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e.omdep.near`                  |
| Sui          | `nep141:sui-c1b81ecaf27933252d31a963bc5e9458f13c18ce.omft.near`                      |
| Stellar      | `nep245:v2_1.omni.hot.tg:1100_111bzQBB65GxAPAVoxqmMcgYo5oS3txhqs1Uh1cgahKQUeTUq1TJu` |
| Aleo (USDCx) | `nep141:aleo-usdcx.omft.near`                                                        |

USDT:

| Chain            | assetId                                                                        |
| ---------------- | ------------------------------------------------------------------------------ |
| NEAR             | `nep141:usdt.tether-token.near`                                                |
| Arbitrum (USDT0) | `nep141:arb-0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9.omft.near`              |
| Ethereum         | `nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near`              |
| Solana           | `nep141:sol-c800a4bd850783ccb82c2b2c7e84175443606352.omft.near`                |
| Polygon          | `nep141:pol-0xc2132d05d31c914a87c6611c10748aeb04b58e8f.omdep.near`             |
| BSC              | `nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near`             |
| Tron             | `nep141:tron-d28a265909efecdcee7c5028585214ea0b96f015.omft.near`               |
| Aptos            | `nep141:aptos-88cb7619440a914fe6400149a12b443c3ac21d59.omft.near`              |
| Optimism         | `nep245:v2_1.omni.hot.tg:10_359RPSJVdTxwTJT9TyGssr2rFoWo`                      |
| Avalanche        | `nep141:avax-0x9702230a8ea53601f5cd2dc00fdbc13d4df4a8c7.omdep.near`            |
| TON              | `nep245:v2_1.omni.hot.tg:1117_3tsdfyziyc7EJbP2aULWSKU4toBaAcN4FdTgfm5W1mC4ouR` |

DAI:

| Chain         | assetId                                                           |
| ------------- | ----------------------------------------------------------------- |
| Ethereum      | `nep141:eth-0x6b175474e89094c44da98b954eedeac495271d0f.omft.near` |
| Gnosis (xDAI) | `nep141:gnosis.omft.near`                                         |

Examples: USDC Ethereum → USDT Tron qualifies. USDC Ethereum → USDC Monad does not, because the Monad id is not listed.
