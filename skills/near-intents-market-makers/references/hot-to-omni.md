# Move HOT Liquidity to Omni Tokens

Source: https://docs.near-intents.org/integration/market-makers/hot-to-omni.md, https://docs.near-intents.org/changelog/overview.md

## What changed

BNB Chain, Polygon, and Avalanche tokens now quote and settle as Omni asset IDs (`nep141:....omdep.near`). Solver balances held under the legacy HOT asset ID (`nep245:v2_1.omni.hot.tg:...`) are different tokens: they stay on your Intents account (not moved, not burned) but cannot fill a quote for the Omni ID. Replace any hardcoded legacy HOT `nep245` IDs with the Omni IDs.

Per-token mapping (legacy HOT ID -> Omni ID): https://docs.near-intents.org/changelog/entries/2026-11-09-evm-omni-token-ids.md

## 1. Withdraw the legacy HOT asset to your wallet

Withdraw each legacy HOT balance to your own wallet address on that chain. Withdraw the legacy HOT asset ID; whatever stays inside Intents remains a HOT balance and still cannot fill Omni quotes. Withdrawal mechanics: `near-intents-verifier-contract` skill or the Intents SDK (`near-intents-devkit`).

## 2. Deposit it back as the Omni asset

From that wallet, deposit back as the new Omni asset via a 1Click origin-chain quote where origin and destination are both the Omni ID:

| Field              | Value                                    |
| ------------------ | ---------------------------------------- |
| `originAsset`      | New Omni asset ID                        |
| `destinationAsset` | Same new Omni asset ID                   |
| `depositType`      | `ORIGIN_CHAIN`                           |
| `recipient`        | Your solver account (`your-solver.near`) |
| `recipientType`    | `INTENTS`                                |
| `refundTo`         | The wallet that received the withdrawal  |
| `refundType`       | `ORIGIN_CHAIN`                           |
| `amount`           | Amount in the token's smallest unit      |

Send `amountIn` from the quote to its `depositAddress`. Request shape: the 1Click origin-chain quote (`near-intents-1click-api` skill).

Deposit the Omni ID, not the HOT ID. Depositing the old ID re-credits a HOT balance that still cannot fill Omni quotes.

## 3. Verify before quoting

Check the Omni balance with `mt_balance_of` on `intents.near` (`near-intents-verifier-contract` skill, balances) or on https://near.com, then subscribe to and quote the Omni ID.
