# Going Live

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/going-live.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/introduction.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/about-1click-api.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/authentication.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/verify-quote-signature.md

## Prerequisites

- A small amount of tokens on any supported chain (https://docs.near-intents.org/resources/chain-support.md).
  There is **no testnet**.
- A partner JWT from https://partners.near-intents.org/home. Without it, 25 bps extra apply on non-`ANY_INPUT` quotes.
- Agreement to the 1Click Terms of Service (https://docs.near-intents.org/security-compliance/terms-of-service.md).

## Production checklist

- Resolve `assetId` and `decimals` from `GET /v0/tokens` at runtime. Do not hardcode amounts in human units.
- Use `dry: true` for previews and `dry: false` only when the user commits.
- Verify `signature` with `verifyQuoteSignature()` (SDK 0.1.24 or later), and store the full quote response.
- Display and send exactly `quote.amountIn` to `quote.depositAddress`, with `depositMemo` when present.
- Pick a `deadline` that exceeds origin-chain confirmation time (Bitcoin about 1 hour).
- Call `POST /v0/deposit/submit` with the tx hash to speed detection.
- Poll `GET /v0/status` to a terminal state (`SUCCESS`, `REFUNDED`, `FAILED`) and surface `refundedAmount` / `refundReason`.
- Respect per-chain minimums (https://docs.near-intents.org/resources/swap-limits.md).
- Configure `appFees` and `referral` (`fee-config.md`).
- Review proactive security handling of suspicious flows
  (https://docs.near-intents.org/security-compliance/proactive-intents-security.md).

## Troubleshooting

| Symptom                               | Actions                                                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Swap taking a long time               | Check the origin-chain explorer for the deposit. Verify the deposit address matches the quote. Allow up to 15 minutes cross-chain. Check `/v0/status`  |
| Quote rejected: temporary swap limits | Chain-to-chain quotes under that chain's minimum are rejected. See the swap limits page                                                                |
| Swap failed or refunded               | Verify the exact quoted amount was sent. Check the refund address. Ensure the destination address format matches the target chain. Request a new quote |
| Need help                             | Telegram https://t.me/near_intents                                                                                                                     |

## Resources

- Example repo (TypeScript): https://github.com/near-examples/near-intents-examples
- NEAR Intents 102 workshop: https://www.youtube.com/watch?v=U8ngm2hR4a4
- Explorer UI: https://explorer.near-intents.org (search by deposit address)
- SDKs: `sdk.md`
