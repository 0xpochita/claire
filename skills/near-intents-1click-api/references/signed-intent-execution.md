# Signed Intent Execution

Source: https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/signed-intent-execution.md, https://docs.near-intents.org/api-reference/oneclick/generate-an-intent-for-signing.md, https://docs.near-intents.org/api-reference/oneclick/submit-a-signed-intent.md, https://1click.chaindefuser.com/docs/v0/openapi.yaml

Use this when a quote or limit order has `depositType: INTENTS` or `CONFIDENTIAL_INTENTS`. Funds are already
inside NEAR Intents, so the user signs an intent off-chain instead of sending an on-chain deposit. For public
Intents balances this can speed execution. For Confidential Intents it is the **only** path, because there is no
RPC path for confidential intents.

Foreign-to-foreign confidential swaps (`confidentiality` with `ORIGIN_CHAIN` deposits) do **not** use this flow.
They use the normal on-chain deposit.

| Deposit channel              | `depositType`          | How the deposit is made                                        |
| ---------------------------- | ---------------------- | -------------------------------------------------------------- |
| Origin chain transfer        | `ORIGIN_CHAIN`         | Send to `depositAddress`, optionally `POST /v0/deposit/submit` |
| Signed intent                | `INTENTS`              | `generate-intent` → user signs → `submit-intent`               |
| Signed intent (confidential) | `CONFIDENTIAL_INTENTS` | `generate-intent` → user signs → `submit-intent`               |

Auth: both endpoints use **partner** auth (`X-API-Key` recommended, `Authorization: Bearer` legacy). They do not
use the end-user `User-Session` token. The user's authorization is the wallet signature in `signedData`.

## 1. Quote

`POST /v0/quote` with `depositType` `INTENTS` or `CONFIDENTIAL_INTENTS` (and matching `refundType` /
`recipientType` when those balances are also in Intents). Save `depositAddress`, which links the signed intent to
the quote.

## 2. Generate

```typescript
const res = await fetch("https://1click.chaindefuser.com/v0/generate-intent", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-API-Key": "YOUR_API_KEY" },
  body: JSON.stringify({
    type: "swap_transfer",
    standard: "nep413",
    signerId: "user.near",
    depositAddress: "address-from-quote-response",
  }),
});
const { intent, correlationId } = await res.json();
```

| Field            | Required | Values                                                                          |
| ---------------- | -------- | ------------------------------------------------------------------------------- |
| `type`           | yes      | `swap_transfer`                                                                 |
| `standard`       | yes      | `nep413`, `erc191`, `raw_ed25519`, `webauthn`, `ton_connect`, `sep53`, `tip191` |
| `signerId`       | yes      | User's account id                                                               |
| `depositAddress` | yes      | Quote or limit-order deposit address                                            |

The endpoint validates the target state and caller ownership when required. Errors: `400` (invalid input or quote
state), `401`.

Response:

```json
{
  "intent": {
    "standard": "nep413",
    "payload": {
      "recipient": "intents.near",
      "nonce": "Vij2xgAlKBKzAEiS6N1S/hcQLaHzX2s1fNKhBDblXT4=",
      "message": "{\"deadline\":\"2026-07-16T12:00:00.000Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:wrap.near\":\"-1000000000000000000000000\",\"nep141:usdt.tether-token.near\":\"1000000\"}}],\"signer_id\":\"user.near\"}"
    }
  },
  "correlationId": "550e8400-e29b-41d4-a716-446655440000"
}
```

`intent` is a "narrowed" MultiPayload with only `standard` and `payload`:

| `standard`    | `payload` shape                                        |
| ------------- | ------------------------------------------------------ |
| `nep413`      | `{ message, nonce (base64), recipient, callbackUrl? }` |
| `erc191`      | string                                                 |
| `tip191`      | string                                                 |
| `raw_ed25519` | string                                                 |
| `webauthn`    | string                                                 |
| `sep53`       | string                                                 |
| `ton_connect` | `{ type: "text", text }`                               |

For limit orders funded from Intents, each generate call covers the remaining unfunded amount.

## 3. Sign

The user signs the returned payload with their wallet. **Do not modify the payload** between generation and
signing, because the signature must cover the exact payload. The wallet returns `public_key` and `signature`. Merge
them into the generated `intent` to form the full `signedData` MultiPayload. Per-standard layouts are covered in
the `near-intents-verifier-contract` skill (https://docs.near-intents.org/integration/verifier-contract/signing-intents.md).

Required fields per standard in the full MultiPayload (OpenAPI):

| `standard`    | Required fields                                                                  | Key/signature prefixes |
| ------------- | -------------------------------------------------------------------------------- | ---------------------- |
| `nep413`      | `standard, payload, public_key, signature`                                       | `ed25519:` (base58)    |
| `erc191`      | `standard, payload, signature`                                                   | `secp256k1:`           |
| `tip191`      | `standard, payload, signature`                                                   | `secp256k1:`           |
| `raw_ed25519` | `standard, payload, public_key, signature`                                       | `ed25519:`             |
| `webauthn`    | `standard, payload, public_key, signature, client_data_json, authenticator_data` | `p256:` or `ed25519:`  |
| `ton_connect` | `standard, address, domain, timestamp, payload, public_key, signature`           | `ed25519:`             |
| `sep53`       | `standard, payload, public_key, signature`                                       | `ed25519:`             |

## 4. Submit

```typescript
const res = await fetch("https://1click.chaindefuser.com/v0/submit-intent", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-API-Key": "YOUR_API_KEY" },
  body: JSON.stringify({
    type: "swap_transfer",
    signedData: {
      ...intent,
      public_key: "ed25519:YOUR_PUBLIC_KEY",
      signature: "ed25519:YOUR_SIGNATURE",
    },
  }),
});
const { intentHash, correlationId } = await res.json();
```

Response: `{ "intentHash": "44XpLRAuZKoVGs9T4qbSNv33MDKMePPAibA52geVLWFw", "correlationId": "..." }`. Errors:
`400` invalid signature or intent data, `401`.

## 5. Track

Poll `GET /v0/status?depositAddress=...` (plus `depositMemo` if the quote had one), as for any swap. For orders, poll
`GET /v0/orders/{orderId}`.
