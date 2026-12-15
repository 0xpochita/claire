# Authentication and Quote Signatures

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/authentication.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/verify-quote-signature.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/sdk.md, https://1click.chaindefuser.com/docs/v0/openapi.yaml

## Partner JWT ("API key")

Get a JWT from the Partner Dashboard: https://partners.near-intents.org/home.

| Header                        | Status                                    |
| ----------------------------- | ----------------------------------------- |
| `X-API-Key: <jwt>`            | Recommended (`X-API-Key` security scheme) |
| `Authorization: Bearer <jwt>` | Accepted, legacy (`JWT-auth` scheme)      |

```typescript
const response = await fetch("https://1click.chaindefuser.com/v0/quote", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-API-Key": process.env.ONECLICK_JWT! },
  body: JSON.stringify({
    dry: false,
    swapType: "EXACT_INPUT",
    slippageTolerance: 100,
    originAsset: "nep141:wrap.near",
    depositType: "INTENTS",
    destinationAsset: "nep141:usdt.tether-token.near",
    amount: "1000000000000000000000000",
    recipient: "your-account.near",
    recipientType: "INTENTS",
    refundTo: "your-account.near",
    refundType: "INTENTS",
    deadline: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  }),
});
```

Effects:

- Without a JWT, quotes carry an extra **0.25% (25 bps)** on every non-`ANY_INPUT` quote.
- With a JWT you get the partner fee schedule: typically 20 bps, or 1 bp on stablecoin and same-asset multichain routes (`fee-config.md`).
- Required for `ANY_INPUT` (authorized partners), limit orders, `generate-intent`/`submit-intent`, reusable deposit
  addresses (together with the user session), and the Explorer API.
- Store the token in env vars or a secret manager and never commit it.

Header naming varies across the guides. Most quote examples use `Authorization: Bearer YOUR_JWT_TOKEN`, while the
API-key page, signed-intent and order guides use `X-API-Key`. Both are accepted for the partner JWT. Do not confuse
either with the end-user **User-Session** bearer token (`confidential-swaps.md`), which also travels as
`Authorization: Bearer`. When both are needed (reusable addresses, user-owned orders), send the partner JWT as
`X-API-Key` and the user session as `Authorization`.

## Verify quote signatures

1Click signs quote payloads so you can detect tampering (MITM, proxies) before you use fields like `depositAddress`.

Signed message: the Base58-encoded SHA-256 hash of a deterministic JSON object, serialized with
`json-stable-stringify`:

```typescript
stringify({ ...quoteRequest, ...quoteResponse, timestamp });
```

Both dry and live quotes are signed. Live quotes include extra execution fields (e.g. `depositAddress`) in the
signed payload. Responses carry `signature` and `timestamp`. Verify both before you consume the payload, and store
the full quote with its `signature` for dispute resolution.

Recommended (requires `@defuse-protocol/one-click-sdk-typescript` **0.1.24 or later**):

```typescript
import { verifyQuoteSignature } from "@defuse-protocol/one-click-sdk-typescript";

const quoteResponse = await fetch("https://1click.chaindefuser.com/v0/quote", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(quoteRequest),
}).then((r) => r.json());

if (!verifyQuoteSignature(quoteResponse)) {
  throw new Error("Invalid quote signature");
}
```

The page title says "quote and status payloads", but the docs show verification only for quote responses. They do
not publish the 1Click public key or the signature algorithm for manual verification, so use the SDK function.
