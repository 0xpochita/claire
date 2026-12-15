# Fees and Swap Limits

Source: https://docs.near-intents.org/resources/fees.md, https://docs.near-intents.org/resources/swap-limits.md, https://docs.near-intents.org/security-compliance/terms-of-service.md (Section 6, Schedule 1), https://docs.near-intents.org/getting-started/what-are-intents.md, https://docs.near-intents.org/changelog/overview.md

## Fee layers

| Fee                             | Rate                       | Collected by / sent to                                                                                                                | Applies to                                                                   |
| ------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Protocol fee                    | 0.0001% (1 pip)            | On-chain by `intents.near`; sent to `fee_collector` (NEAR account `7066024d3f20f94de601c003163367873cca78507eeca4df66d9be645f197f05`) | Every transfer, swap or transaction                                          |
| near-intents.org fee            | 0.2%                       | `fefundsadmin.sputnik-dao.near`                                                                                                       | Swaps executed through the near-intents.org UI, on top of the protocol fee   |
| Withdrawal fee                  | 0.1%                       | -                                                                                                                                     | NEAR, ZEC and STRK withdrawn to Solana                                       |
| 1Click platform fee             | See table below            | 1Click                                                                                                                                | 1Click quotes, on top of the protocol fee. Not applied to `ANY_INPUT` quotes |
| Quote improvement fee           | 50/50 split of improvement | Protocol                                                                                                                              | 1Click fills better than the quoted price                                    |
| Confidential Infrastructure Fee | Set by Intents Technology  | Intents Technology                                                                                                                    | Confidential swaps                                                           |

Also possible on any route (ToS Schedule 1, 7.1): network gas, bridge fees, solver spreads, front-end fees, third-party provider fees, Confidential Intents processing fees, yield protocol fees, withdrawal fees.

## 1Click platform fee

| Request                    | Default                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Without API key            | Additional 0.25% (25 bps) on every non-`ANY_INPUT` quote. Submitted `appFees` are kept and 25 bps is added on top                           |
| With API key, no `appFees` | 0.20% (20 bps); 0.01% (1 bp) for stablecoin pairs (USDC, USDT, DAI) and same-asset multichain routes                                        |
| With API key and `appFees` | Split 50/50, 1Click keeps at least 20 bps (or 1 bp on stablecoin / same-asset multichain routes), subject to partner-specific configuration |

API key: apply at `https://partners.near-intents.org/`. Exact stablecoin `assetId` list: https://docs.near-intents.org/integration/distribution-channels/1click-api/fee-config/stablecoin-fee-assets.md (see `near-intents-1click-api`).

### appFees

```json
{
  "appFees": [
    {
      "recipient": "your-wallet.near",
      "fee": 50
    }
  ]
}
```

`fee` is in basis points of the input token (50 = 0.5%).

Revenue share on the generic policy (authenticated partners):

- Default 50/50. 1Click's half has a 20 bps minimum (1 bp on stablecoin and same-asset multichain routes).
- Any `fee` below 40 is charged as your half plus 20.
- `"fee": 21` gives 11 bps to you and 20 bps to 1Click, 31 bps charged.
- `"fee": 40` gives 20 and 20.
- Exceptions and custom agreements exist (Partner Portal).

ToS framing: the "revenue share" is a mechanical split of the AppFee into the Infrastructure Fee and the developer portion. The developer portion is paid to the designated Developer Wallet, automatically where feasible or periodically (for example monthly) subject to a Payout Threshold, in NEAR, NEAR-native stablecoins (USDC/USDT on NEAR) or another asset. Unregistered developers get no AppFee share. Fees are non-refundable and may apply even if a transaction fails.

### Quote improvement fee

- If execution fills at a better price than quoted, the difference is split 50/50 between the user and the protocol.
- Eligible: real cross-asset swaps (not same-token moves), while the quote is fresh, within about 30 minutes of issue.
- Zero if execution did not beat the quote.
- ToS 6.7 calls this the Capture Share and requires developers to disclose to end-users that unfavourable variance within slippage is borne by the user while favourable variance may be partly retained.

### Confidential swaps

- No AppFee, no developer share, no default rebate. Fee may be fixed, a percentage or other basis, varies by route/asset/volume/developer, and is deducted at settlement (ToS 6.8, Schedule 1 Section 6).
- Since Oct 27, 2026 all 1Click swaps settle confidentially. The fees page does not state how this interacts with the public 1Click fee table above; treat the Fee Documentation and Partner Portal as authoritative.

### Protocol governance

The Verifier contract is governed by a DAO and administrative roles that can change protocol fee parameters and fee recipients, pause, lock accounts and more. The protocol fee is bounded in code only at not greater than 100%.

## Swap limits (minimum USD size)

Applies only to 1Click `POST /v0/quote` when `depositType` is `ORIGIN_CHAIN` and `recipientType` is `DESTINATION_CHAIN`. Deposits into Intents and withdrawals from Intents are not subject to it.

Valuation: `amount` converted to USD with the token's origin-chain decimals and USD price. `EXACT_INPUT` uses the origin token; `EXACT_OUTPUT` uses the destination token. An amount equal to the minimum is accepted.

| Chain      | Minimum | Applies when            | Error `message` (HTTP 400, no quote)                 |
| ---------- | ------- | ----------------------- | ---------------------------------------------------- |
| Tron       | $100    | Origin token is on Tron | `Temporary swap limits: minimum swap amount is $100` |
| All others | None    | -                       | -                                                    |

Chains listed with no minimum: BNB Chain, ADI, Aleo, Aptos, Arbitrum, Avalanche, Base, Bera, Bitcoin, Bitcoin Cash, Cardano, Dash, Dogecoin, Ethereum, Fogo, Gnosis, HyperEVM, Hyperliquid, Litecoin, Monad, Movement, NEAR, Optimism, Plasma, Polygon, Quantus, Robinhood Chain, Scroll, Solana, Starknet, Stellar, Sui, TON, XLayer, XRP Ledger, Zcash.

Bridge minimum: a quote that clears this table can still be rejected when a bridge needs a larger token amount. That `message` starts with `Amount is too low for bridge, try at least`.

History: a temporary $1,000 minimum on nine chains was announced Sep 9, 2026 and the Tron $100 minimum Sep 14, 2026. The current swap-limits page lists only Tron, so the $1,000 rule is not in effect per that page. The swap-limits page is the one updated when a limit changes.

## Recovery threshold (ToS 12.4)

Intents Technology will not consider recovery requests arising from developer or end-user error when the affected assets were worth less than USD 300 at transfer time. Above that it is discretionary, with an indicative 14-day target after approval and receipt of all information.
