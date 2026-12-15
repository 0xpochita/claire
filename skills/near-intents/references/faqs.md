# FAQs

Source: https://docs.near-intents.org/resources/faqs.md, https://docs.near-intents.org/getting-started/what-are-intents.md

## General

- Testnet: none, and no plans for one. Test on NEAR mainnet with separate dev/test accounts and small amounts.
- Earn (1Click): routes users into third-party yield protocols through normal 1Click quotes. Receipt tokens can stay in Intents or go to a destination-chain wallet. See `near-intents-1click-api`.
- Hyperliquid: use Hyperliquid USDC as `destinationAsset` on a normal 1Click quote; USDC is credited to the user's Hyperliquid perps balance. You can also deposit USDC from Hyperliquid to the quote `depositAddress`.
- Limit Orders (1Click): rest a confidential swap at a user-set price. Not the same as Perpetuals limit orders on near.com.
- Security: atomic execution enforced by `intents.near`; transactions either complete with all conditions met or revert and refund to the refund address.
- Market maker competition: an intent is broadcast to multiple market makers who bid on price, speed and execution quality.

## Deposits

Deposit lifecycle (deposit addresses):

1. Foreign-chain transfer completes.
2. When the unique deposit address balance becomes positive, the indexer creates a deposit event with status `PENDING`.
3. Tokens are collected into storage; result is `COMPLETED` or `FAILED`.
4. `FAILED` deposits are handled manually and eventually updated to `COMPLETED`.
5. On EVM networks deposits can skip `PENDING`.

Deposit address types:

- One-time: returned on a 1Click quote as `depositAddress`.
- Standing: a reusable deposit address (1Click).
- Bridge API (`deposit_address`) closes from Nov 11, 2026.

Recommendation: start with a small amount, then connect the wallet and check tokens.

### NEAR deposits to the Verifier

Only `ft_transfer_call` deposits NEP-141 tokens from NEAR to `intents.near`:

```javascript
<TOKEN_ACCOUNT_ID>::ft_transfer_call({
  "receiver_id": "intents.near",
  "amount": "1234",
  "msg": "{\"receiver_id\": \"<ACCOUNT_ID>\"}"
})
```

`msg` may be empty; funds are then credited to `sender_id` (the caller). Native NEAR must be wrapped to wNEAR (`wrap.near`) first for direct Verifier use.

### EVM custom-contract deposits

No restriction on how the deposit is executed. Listeners track ERC-20 `Transfer` events and regular or internal native transfers to supported deposit addresses. Any transaction that emits a valid `Transfer` event (or native value transfer) to the deposit address is detected, even from a custom method such as `withdraw()`.

### Solana

`tx_hash` is empty in the `recent_deposit` response for SOL deposits because deposit tracking works differently on Solana.

### BTC dust

Very small amounts (e.g. 5,000 sats) are treated as dust with special business logic, which may delay sweeping. For a BTC deposit that never finalized on NEAR, see the refund flow in `bridges.md`.

## ETH connector migration (`aurora` to `eth.bridge.near`)

After the ETH connector split, the `aurora` contract acts as a NEP-141 proxy to `eth.bridge.near`:

1. All new deposits are treated as `eth.bridge.near`, even if triggered from the `aurora` contract or from inside Aurora Mainnet. Withdrawals of legacy `aurora` arrive on NEAR as `eth.bridge.near`.
2. Already deposited ETH@NEAR (`aurora`) can be migrated permissionlessly by withdrawing from `intents.near` and depositing back, in a single transaction.

Option 1, `ft_withdraw()` transaction, or option 2, `ft_withdraw` intent, both with:

```json
{
  "token": "aurora",
  "receiver_id": "intents.near",
  "amount": "1234",
  "memo": "Migrate ETH: aurora -> eth.bridge.near",
  "msg": "<USER_ACCOUNT_ID>"
}
```

The front-end `https://app.near-intents.org` detects legacy tokens and prompts the user to sign a migration intent.

## Fees (quick answer)

1Click charges an extra 0.25% (25 bps) on unauthenticated quotes. Authenticated requests use the partner schedule (typically 20 bps, or 1 bp on stablecoin and same-asset multichain routes), plus network gas and market maker spreads. Details in `fees-and-limits.md`.
