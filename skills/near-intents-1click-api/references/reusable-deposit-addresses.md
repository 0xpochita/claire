# Reusable Deposit Addresses

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/reusable-deposit-addresses.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/swap-types.md, https://1click.chaindefuser.com/docs/v0/openapi.yaml

Permanent per-chain deposit addresses for a user. The user saves them (wallet, exchange) and sends any time. Each
deposit is its own history row, and the user **receives the coin they sent**. Technically this is an `ANY_INPUT`
quote with `originAsset: "1cs_v1:any"` and `destinationAsset: "1cs_v1:original"`.

- EVM chains (Ethereum, Arbitrum, Base, ...) share one address. Other chains (Solana, Bitcoin, ...) have one address in their own format.
- An entry with `memo` requires the sender to include that memo.
- One set of addresses per user for now. Several sets per user are planned.
- Anyone can send to the addresses. Reading them requires that user's session.

## Headers (on both GET /v0/quotes and POST /v0/quote)

```
Authorization: Bearer <user session JWT>
X-API-Key: <partner API key>
```

| Header          | Required for                                                                             | If omitted                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `X-API-Key`     | Your app (Partner Dashboard key)                                                         | `POST /v0/quote` is rejected                                                                                   |
| `Authorization` | The owning user (session from `POST /v0/auth/authenticate`, see `confidential-swaps.md`) | The call can still succeed, but the address has no owner and `GET /v0/quotes` for that user will not return it |

Always send the user session on create.

## 1. Find an existing address

`GET /v0/quotes` is **provisional**. The response shape can change, and it is not in the OpenAPI spec.

```bash
curl "https://1click.chaindefuser.com/v0/quotes?filter[swapType]=ANY_INPUT" \
  -H "Authorization: Bearer USER_SESSION_JWT" \
  -H "X-API-Key: PARTNER_API_KEY"
```

Pick the item with `attributes.originAsset == "1cs_v1:any"` and `attributes.destinationAsset == "1cs_v1:original"`.
If it is not on this page, request `links.next` until `links.next` is `null`.

```json
{
  "data": [
    {
      "type": "quotes",
      "attributes": {
        "originAsset": "1cs_v1:any",
        "destinationAsset": "1cs_v1:original",
        "depositAddress": "internal-account.near",
        "chainDepositAddresses": [
          { "blockchain": "eth", "address": "0x76b4c56085ED136a8744D52bE956396624a730E8" }
        ]
      }
    }
  ],
  "links": { "next": null }
}
```

Show `attributes.chainDepositAddresses`. `depositAddress` is the internal 1Click account, so do not show it to the user.

## 2. Create (only if none exists)

`slippageTolerance` is in bps (`50` = 0.5%). `deadline` must be **exactly** `2038-01-01T00:00:00.000Z`. A deadline
derived from the current time expires the address.

```bash
curl -X POST https://1click.chaindefuser.com/v0/quote \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer USER_SESSION_JWT" \
  -H "X-API-Key: PARTNER_API_KEY" \
  -d '{
    "dry": false,
    "swapType": "ANY_INPUT",
    "originAsset": "1cs_v1:any",
    "depositType": "INTENTS",
    "destinationAsset": "1cs_v1:original",
    "amount": "0",
    "slippageTolerance": 50,
    "recipient": "<user account>",
    "recipientType": "INTENTS",
    "refundTo": "<user account>",
    "refundType": "INTENTS",
    "deadline": "2038-01-01T00:00:00.000Z"
  }'
```

Read `quote.chainDepositAddresses`:

```json
{
  "correlationId": "550e8400-e29b-41d4-a716-446655440000",
  "quote": {
    "depositAddress": "internal-account.near",
    "chainDepositAddresses": [
      { "blockchain": "eth", "address": "0x76b4c56085ED136a8744D52bE956396624a730E8" },
      { "blockchain": "base", "address": "0x76b4c56085ED136a8744D52bE956396624a730E8" },
      { "blockchain": "sol", "address": "SoLanaExampleDepositAddress1111111111111111111" },
      { "blockchain": "stellar", "address": "GEXAMPLESTELLARDEPOSITADDRESS", "memo": "1111111" }
    ]
  }
}
```

`ChainDepositAddress`: `blockchain` (same enum as `/v0/tokens`), `address`, `memo?` (required on chains like
Stellar, XRP, TON). Each entry forwards to the Intents account in `depositAddress`. `chainDepositAddresses` is
present only for public `ANY_INPUT` quotes with `depositType: INTENTS`.

## Concurrency

If two creates for the same user overlap, one succeeds and the other returns HTTP **400** with a `message` string
and no `errorCode`. List the user's quotes again and use the existing address.

## Confidential balance

Use the same create request with `recipientType: "CONFIDENTIAL_INTENTS"` and `confidentiality: "basic"`. Leave
`depositType` as `INTENTS`. Other people cannot see who owns the address.
