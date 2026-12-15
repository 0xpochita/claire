# Earn (Yield Vaults via 1Click)

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/earn.md

Earn routes users into third-party yield protocols. The user pays a supported asset and receives **fungible
receipt tokens** (for example vault shares). NEAR Intents does not run these protocols, set APY or guarantee
principal.

## Integration model

There is no separate yield endpoint. Earn uses the standard lifecycle:

1. Resolve `assetId`s with `GET /v0/tokens`.
2. `POST /v0/quote`.
3. Deposit and track with `GET /v0/status`.

- Deposit: `originAsset` = payment asset, `destinationAsset` = receipt token.
- Withdraw: `originAsset` = receipt token, `destinationAsset` = payout asset.
- All swap types apply.

| Field                         | On deposit                                                 | On withdraw                                              |
| ----------------------------- | ---------------------------------------------------------- | -------------------------------------------------------- |
| `depositType`                 | Where the payment comes from (`ORIGIN_CHAIN` or `INTENTS`) | Where the shares come from (`ORIGIN_CHAIN` or `INTENTS`) |
| `recipient` / `recipientType` | Where receipt tokens go (`DESTINATION_CHAIN` or `INTENTS`) | Where the payout goes (`DESTINATION_CHAIN` or `INTENTS`) |

## Receipt tokens

Only instruments listed in `/v0/tokens` that return quotes are available. Confirm ids before shipping.

| Symbol      | Protocol                     | Chain  | Decimals | Receipt `assetId`                                                  |
| ----------- | ---------------------------- | ------ | -------- | ------------------------------------------------------------------ |
| `gtUSDCp`   | Gauntlet USDC Prime (Morpho) | `base` | 18       | `nep141:base-0x0bb69b79bc829e1cfcc34a740110886d98d2bd14.omft.near` |
| `TLO`       | Taler USDC                   | `eth`  | 8        | `nep141:eth-0x0f38f1ce62776d4a0038bc6cac66877a5687383b.omft.near`  |
| `kV-gtSOLb` | Kamino SOL                   | `sol`  | 9        | `nep141:sol-0xa69aa1bcb03a369e338156a8718ad60271145803.omdep.near` |

The list can be expanded on demand. Protocols in the Yield.xyz DeFi yields catalog are usually faster to add.
Listings and liquidity change, and a quote may return `No liquidity available` or reject an unsupported delivery
mode.

## Deposit: Ethereum USDC → TLO on an Ethereum wallet

```typescript
const quote = await fetch("https://1click.chaindefuser.com/v0/quote", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer YOUR_JWT_TOKEN" },
  body: JSON.stringify({
    dry: false,
    swapType: "EXACT_INPUT",
    slippageTolerance: 100,
    originAsset: "nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omft.near",
    destinationAsset: "nep141:eth-0x0f38f1ce62776d4a0038bc6cac66877a5687383b.omft.near",
    amount: "100000000",
    depositType: "ORIGIN_CHAIN",
    recipient: "0xYourEvmAddress",
    recipientType: "DESTINATION_CHAIN",
    refundTo: "0xYourEvmAddress",
    refundType: "ORIGIN_CHAIN",
    deadline: "2026-12-31T00:00:00.000Z",
  }),
});
```

`100000000` = 100 USDC (6 decimals). To hold the shares in Intents instead, set `recipient: "user.near"` and
`recipientType: "INTENTS"`.

## Withdraw: TLO in Intents → Ethereum USDC

```typescript
const quote = await fetch("https://1click.chaindefuser.com/v0/quote", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer YOUR_JWT_TOKEN" },
  body: JSON.stringify({
    dry: false,
    swapType: "EXACT_INPUT",
    slippageTolerance: 100,
    originAsset: "nep141:eth-0x0f38f1ce62776d4a0038bc6cac66877a5687383b.omft.near",
    destinationAsset: "nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omft.near",
    amount: "10000000000",
    depositType: "INTENTS",
    recipient: "0xYourEvmAddress",
    recipientType: "DESTINATION_CHAIN",
    refundTo: "user.near",
    refundType: "INTENTS",
    deadline: "2026-12-31T00:00:00.000Z",
  }),
});
```

`10000000000` = 100 TLO (8 decimals). To keep the payout in Intents, set `recipient: "user.near"` and
`recipientType: "INTENTS"`. If the shares are on the origin chain, use `depositType: "ORIGIN_CHAIN"` with matching
refund fields. Quote from the balance you intend to redeem and do not assume a fixed share-to-underlying rate.
A `depositType: INTENTS` withdraw is funded with signed intent execution (`signed-intent-execution.md`).

## APY

1Click returns no APY or protocol metadata. Use the Yield.xyz API: "List yields"
(https://docs.yield.xyz/reference/yieldscontroller_getyields) to find the yield matching the receipt token, then
"Get a yield" (https://docs.yield.xyz/reference/yieldscontroller_getyield). This data is third-party and not
guaranteed by 1Click.

## Fees and disclosures

- 1Click platform fees apply as for other quotes (`fee-config.md`).
- Protocols may charge their own fees.
- Yield, share price and principal are not guaranteed. Align disclosures with Terms of Service §7
  (https://docs.near-intents.org/security-compliance/terms-of-service.md#7-special-asset-types-and-disclaimers).
