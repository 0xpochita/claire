# Confidential Intents for Solvers

Source: https://docs.near-intents.org/integration/market-makers/confidential-intents.md, https://docs.near-intents.org/integration/market-makers/confidential-liquidity.md, https://docs.near-intents.org/integration/market-makers/confidential-example.md

## Architecture

| Chain         | Role                                                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| NEAR (public) | `intents.near` credits deposited balances                                                                                              |
| FAR (private) | Permissioned NEAR fork, small validator set, no public networking. `intents.far` executes swaps with shielded balances. RPC is private |

- **Shield (public -> private):** a `transfer` on `intents.near` to the Treasury account with a memo naming the recipient. The Private Bridge mints the same amount on FAR as IMT tokens.
- **Unshield (private -> public):** an `imt_burn` on FAR with a memo naming the NEAR recipient; the bridge releases backing tokens from the Treasury on NEAR.
- The bridge is request-driven (processes deposits/burns via RPC requests), not event-watching. You never call it directly; 1Click and near.com drive it.
- Swaps settle entirely on FAR via `token_diff`, invisible to public indexers.
- Your NEAR account id and signing key are the same on both contracts.

## Constants

| Name                                                | Value                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------ |
| `PRIVATE_INTENTS_CONTRACT`                          | `intents.far`                                                      |
| `PRIVATE_INTENTS_CONTRACT_SALT`                     | `e110f317` (4 bytes; do not change)                                |
| `PRIVATE_TREASURY_ACCOUNT_ID` (Treasury and minter) | `51e8f94d77b5e90dc9852ca6113771e11e8382ce69473a75e313e41665de7cbe` |
| `CONFIDENTIAL_INTENTS_POA_ENCRYPTION_PUBLIC_KEY`    | `9d0efd1352c4a4075d8dde5ab6c217faa7f92cdc93dec84eb719644a133a0473` |
| `ONE_CLICK_BASE_URL`                                | `https://1click.chaindefuser.com`                                  |
| `PRIVATE_RELAY_WS_URL`                              | Provided by the Defuse team                                        |

Only `SOLVER_INSTANCE_ID` and `PARTNER_JWT` are solver-specific.

## Asset identifiers

IMT (Intents Multi-Token), backed 1:1 by tokens locked in the Treasury:

```
imt:<ACCOUNT_ID>:nep141:<token>
imt:51e8f94d77b5e90dc9852ca6113771e11e8382ce69473a75e313e41665de7cbe:nep141:wrap.near
```

```typescript
export function privateAssetIdentifier(assetId: string): string {
  return `imt:${process.env.PRIVATE_TREASURY_ACCOUNT_ID}:${assetId}`;
}
```

Use `imt:` IDs for subscribing, pair checks, and building `token_diff`. Use public IDs (no `imt:` prefix) for 1Click balance queries; the API strips the prefix in responses.

## Private relay

- Separate WebSocket (`PRIVATE_RELAY_WS_URL`), same Partner JWT (`Authorization: Bearer`), access from the Defuse team.
- Broadcasts confidential quote requests (IMT asset IDs) and collects signed quotes.
- Uses `quote_status_extended` instead of `quote_status`.
- Verifies signatures against public `intents.near`, reads balances from FAR.
- Does not settle directly; the Private Bridge mints/burns across the boundary.

```typescript
const solverInstanceId = process.env.SOLVER_INSTANCE_ID?.trim();

function withSolverInstanceId(url: string): string {
  if (!solverInstanceId) return url;
  const relayUrl = new URL(url);
  relayUrl.searchParams.set("instance_id", solverInstanceId);
  return relayUrl.toString();
}

const ws = new WebSocket(withSolverInstanceId(process.env.PRIVATE_RELAY_WS_URL!), {
  headers: { Authorization: `Bearer ${process.env.PARTNER_JWT}` },
});
```

Subscriptions:

```typescript
await this.sendRequestToRelay("subscribe", ["quote_status_extended"]);
await this.sendRequestToRelay("subscribe", ["shield_status", null, true]);
```

- `quote_status_extended`: no third param, no ack, no redelivery. Act only on `event_type: "quote_settle_successful"` before releasing funds.
- `shield_status`: guaranteed delivery; ack with `[params.subscription, params.seq]`.

```typescript
private async acknowledgeShieldStatus(
  params: Record<string, unknown>,
  logger: LoggerService
): Promise<boolean> {
  if (typeof params.subscription !== 'string' || typeof params.seq !== 'number') {
    return false;
  }
  try {
    await this.sendRequestToRelay(RelayMethod.ACKNOWLEDGE, [params.subscription, params.seq], logger);
    return true;
  } catch (error) {
    logger.error('Error acknowledging shield status', error);
    return false;
  }
}
```

`shield_status` event (`status: "unshielded"` when funds were released to public; `seq` present only with guaranteed delivery):

```json
{
  "jsonrpc": "2.0",
  "method": "event",
  "params": {
    "subscription": "00000000-0000-0000-0000-000000000000",
    "data": { "quote_hash": "00000000000000000000000000000000", "status": "unshielded" },
    "seq": 1
  }
}
```

## Versioned nonces

Required for confidential intents. Fresh per quote (removes the 1-trade-per-nonce throughput cap of the public demo nonce).

```typescript
import { VersionedNonceBuilder } from "@defuse-protocol/intents-sdk";

const quoteDeadlineMs = params.min_deadline_ms + quoteDeadlineExtraMs;
const deadline = new Date(Date.now() + quoteDeadlineMs);
const nonce = VersionedNonceBuilder.encodeNonce(Buffer.from("e110f317", "hex"), deadline);
```

A wrong salt fails verification.

## Signing the swap

Same `token_diff` and NEP-413 flow as public solving; only asset IDs (`imt:`), `recipient` (`intents.far`), and nonce change.

```typescript
const message = {
  signer_id: nearService.getIntentsAccountId(),
  deadline: deadline.toISOString(),
  intents: [
    {
      intent: "token_diff",
      diff: {
        [params.defuse_asset_identifier_in]: params.exact_amount_in
          ? params.exact_amount_in
          : amount,
        [params.defuse_asset_identifier_out]: `-${params.exact_amount_out ? params.exact_amount_out : amount}`,
      },
    },
  ],
};
const messageStr = JSON.stringify(message);
const quoteHash = serializeIntent(messageStr, "intents.far", nonce, "nep413");
const signature = await nearService.signMessage(quoteHash);
```

## Response format: `private_signed_data`

```typescript
interface PrivateSignedData {
  shield?: SignedData;
  swap: SignedData;
  recover?: SignedData;
  solver_id?: string;
}

interface SignedData {
  standard: "nep413" | "erc191" | "raw_ed25519";
  payload: { recipient: string; nonce: string; message: string };
  public_key: string;
  signature: string;
}
```

| Leg       | Required            | Contract (`recipient`) | Required shape                                                                                                                 |
| --------- | ------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `shield`  | No                  | `intents.near`         | A single `transfer` whose `receiver_id` is the Treasury, memo = encrypted recipient. Triggers IMT mint on FAR                  |
| `swap`    | Yes                 | `intents.far`          | Exactly one `token_diff`; optional `imt_burn` (minter = Treasury account) to release output immediately. No other intent types |
| `recover` | If `shield` present | `intents.far`          | A single `imt_burn` (minter = Treasury account) for the shielded amount. Same nonce as `swap`, so only one can land            |

Validation errors (quote dropped, not scored low):

- `shield intent must be a single transfer`, `shield transfer receiver is not the treasury account`
- `swap intents must contain exactly one token_diff`, `swap intents contain an unexpected intent`, `swap burn minter is not the minter account`
- `recover intent must be a single imt_burn`, `recover burn minter is not the minter account`
- `shield without recover`

Minimal response (swap only), using `amount_out` for exact-in and `amount_in` for exact-out:

```typescript
const quoteResponse = {
  quote_output: { amount_out: calculatedAmount },
  private_signed_data: {
    swap: swapIntent.signedData,
    solver_id: process.env.SOLVER_ID,
  },
};
```

The confidential examples omit `quote_id` and the JSON-RPC envelope. The docs do not say whether the private relay still requires `quote_id`; the public `quote_response` does.

Full bundle on the wire (shield public liquidity, swap, recover):

```json
{
  "quote_output": { "amount_out": "300" },
  "private_signed_data": {
    "shield": {
      "standard": "nep413",
      "payload": {
        "recipient": "intents.near",
        "nonce": "Vij2xgAlKBKzAEiS6N1S/hfrNi8/We0ieTmcMBti1YE=",
        "message": "{\"deadline\":\"2026-07-16T12:05:00.000Z\",\"intents\":[{\"intent\":\"transfer\",\"tokens\":{\"nep141:ft1.near\":\"500\"},\"receiver_id\":\"<PRIVATE_TREASURY_ACCOUNT_ID>\",\"memo\":\"<encrypted-recipient>\"}],\"signer_id\":\"your-solver.near\"}"
      },
      "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
      "signature": "ed25519:5tk3UyFcAgnd6D4ZAuzEdZqMrneRSiTqe48ptjbjYHwiCy2vTw38uDB3KusW2cEsF3TGcqZXoQmRaeNs2erhPpqu"
    },
    "swap": {
      "standard": "nep413",
      "payload": {
        "recipient": "intents.far",
        "nonce": "Vij2xgAlKBKzAEiS6N1S/hcQLaHzX2s1fNKhBDblXT4=",
        "message": "{\"deadline\":\"2026-07-16T12:05:00.000Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:ft2.near\":\"-300\",\"nep141:ft1.near\":\"500\"}},{\"intent\":\"imt_burn\",\"minter_id\":\"<PRIVATE_TREASURY_ACCOUNT_ID>\",\"tokens\":{\"nep141:ft1.near\":\"500\"},\"memo\":\"your-solver.near\"}],\"signer_id\":\"your-solver.near\"}"
      },
      "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
      "signature": "ed25519:WQXG37prMyT4f1vp6JSvamsjqDR5fSnDiinSPaCoq9sPcDgFGPRiMWX7csqqudDbzc8i6wrfpemgpVX2wQDmwww"
    },
    "recover": {
      "standard": "nep413",
      "payload": {
        "recipient": "intents.far",
        "nonce": "Vij2xgAlKBKzAEiS6N1S/hcQLaHzX2s1fNKhBDblXT4=",
        "message": "{\"deadline\":\"2026-07-16T12:05:00.000Z\",\"intents\":[{\"intent\":\"imt_burn\",\"minter_id\":\"<PRIVATE_TREASURY_ACCOUNT_ID>\",\"tokens\":{\"nep141:ft1.near\":\"500\"},\"memo\":\"your-solver.near\"}],\"signer_id\":\"your-solver.near\"}"
      },
      "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
      "signature": "ed25519:2erhPpquWQXG37prMyT4f1vp6JSvamsjqDR5fSnDiinSPaCoq9sPcDgFGPRiMWX7csqqudDbzc8i"
    },
    "solver_id": "your-solver.near"
  }
}
```

Note: the docs' example writes token keys inside the confidential `message` as public IDs (`nep141:ft1.near`), while the example solver builds `token_diff` from the `imt:`-wrapped IDs on the quote event. Follow the event's IDs for `swap`.

All three legs are signed by the solver's own NEAR key with the same NEP-413 flow. `imt_burn` memos are plaintext (your NEAR account id); only the shield transfer memo is encrypted.

### Encrypting the shield memo

The Private Bridge decrypts the memo to learn whom to mint to; an undecryptable memo is rejected. Layout:

```
base64( version(1 byte) || ephemeralPubKey(32 bytes) || nonce(24 bytes) || ciphertext )
```

```typescript
import nacl from "tweetnacl";

const POA_ENCRYPTION_PUBLIC_KEY_HEX =
  "9d0efd1352c4a4075d8dde5ab6c217faa7f92cdc93dec84eb719644a133a0473";
const KEY_VERSION = 1;

export function encryptRecipient(recipient: string): string {
  const ephemeral = nacl.box.keyPair();
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  const ciphertext = nacl.box(
    new TextEncoder().encode(recipient),
    nonce,
    Buffer.from(POA_ENCRYPTION_PUBLIC_KEY_HEX, "hex"),
    ephemeral.secretKey,
  );
  return Buffer.concat([
    Buffer.from([KEY_VERSION]),
    ephemeral.publicKey,
    nonce,
    ciphertext,
  ]).toString("base64");
}
```

- `recipient` is your own solver account id (the shield `signer_id`), not the end user.
- Fresh ephemeral key pair and nonce per call. The 1Click reference derives both from SHA-256 of `quote_id` so retried shields produce byte-identical intents; do that if you re-sign on retry.

## Moving liquidity (shield / unshield)

Shield before quoting. Route A: 1Click API (scriptable). Route B: near.com Transfer **Main to Confidential** (and **Confidential to Main** back), signed in with the solver's account.

### 1Click shield, three calls per asset

`X-API-Key: $PARTNER_JWT`. Same asset in and out; it is a liquidity move with no counterparty, so `slippageTolerance: 0` is safe. Run once with `"dry": true` and compare `quote.amountOut` to `amount` to see fees.

1. Quote:

```bash
curl -s https://1click.chaindefuser.com/v0/quote \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $PARTNER_JWT" \
  -d '{
    "dry": false,
    "swapType": "EXACT_INPUT",
    "slippageTolerance": 0,
    "originAsset": "nep141:wrap.near",
    "destinationAsset": "nep141:wrap.near",
    "amount": "1000000000000000000000000",
    "depositType": "INTENTS",
    "recipientType": "CONFIDENTIAL_INTENTS",
    "refundType": "INTENTS",
    "recipient": "your-solver.near",
    "refundTo": "your-solver.near",
    "deadline": "2026-11-12T12:00:00.000Z"
  }'
```

Keep `quote.depositAddress` (an account id on `intents.near` for this deposit type).

2. Generate the funding intent:

```bash
curl -s https://1click.chaindefuser.com/v0/generate-intent \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $PARTNER_JWT" \
  -d '{
    "type": "swap_transfer",
    "standard": "nep413",
    "signerId": "your-solver.near",
    "depositAddress": "<quote.depositAddress>"
  }'
```

Response `intent` is a NEP-413 payload (`message`, `nonce`, `recipient`). Sign as-is with the solver key; the nonce is bound to the quote.

3. Submit:

```bash
curl -s https://1click.chaindefuser.com/v0/submit-intent \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $PARTNER_JWT" \
  -d '{
    "type": "swap_transfer",
    "signedData": {
      "standard": "nep413",
      "payload": { "...": "the generated intent" },
      "public_key": "ed25519:...",
      "signature": "ed25519:..."
    }
  }'
```

Poll `GET https://1click.chaindefuser.com/v0/status?depositAddress=<depositAddress>` until `status` is `SUCCESS`. `swapDetails.nearTxHashes` holds the shield tx on `intents.near`; the FAR mint has no public hash.

| Direction                            | `depositType`          | `recipientType`        | `refundType`           |
| ------------------------------------ | ---------------------- | ---------------------- | ---------------------- |
| Shield from `intents.near`           | `INTENTS`              | `CONFIDENTIAL_INTENTS` | `INTENTS`              |
| Shield straight from an origin chain | `ORIGIN_CHAIN`         | `CONFIDENTIAL_INTENTS` | (not specified)        |
| Unshield                             | `CONFIDENTIAL_INTENTS` | `INTENTS`              | `CONFIDENTIAL_INTENTS` |

- Origin chain: 1Click returns a chain deposit address; send tokens there and output is minted confidentially to `recipient` in one hop. No generate/submit needed.
- Unshield: generate-intent returns an `intents.far` transfer to sign; output lands in your `intents.near` balance.

Example-solver scripts (amounts in smallest units; `100000000000000000000000` = 0.1 wNEAR):

```bash
NODE_ENV=local ONE_CLICK_ASSET_ID=nep141:wrap.near ONE_CLICK_AMOUNT=100000000000000000000000 npm run one-click:deposit-confidential
NODE_ENV=local ONE_CLICK_ASSET_ID=nep141:usdt.tether-token.near ONE_CLICK_AMOUNT=1000000 npm run one-click:deposit-confidential
NODE_ENV=local ONE_CLICK_ASSET_ID=nep141:wrap.near ONE_CLICK_AMOUNT=100000000000000000000000 npm run one-click:withdraw-confidential
```

Repo branch: https://github.com/hairy-pointer/near-intents-amm-solver/tree/feat/confidential-amm-solver-mode. Full 1Click endpoint shapes: `near-intents-1click-api` skill.

## Reading confidential balances

No public RPC for `intents.far`; `mt_batch_balance_of` does not work. Use 1Click with a User-Session token.

1. Sign an empty NEP-413 intent (no intents): signer = your account, deadline about 60 seconds out, nonce from `VersionedNonceBuilder.createTimestampedNonceBytes(now)`. Hand-built layout: inner 15-byte nonce `[start time: 8 bytes LE nanoseconds since epoch][7 random bytes]` wrapped with salt `e110f317`. Start time more than 5 minutes off -> `timestamp validation failed`; a plain random 32-byte nonce -> `invalid nonce`. `simulate_intents` does not check this.
2. `POST https://1click.chaindefuser.com/v0/auth/authenticate` with `{ "signedData": { "standard": "nep413", "payload": {...}, "public_key": "ed25519:...", "signature": "ed25519:..." } }` -> `accessToken`, `expiresIn`.
3. `GET https://1click.chaindefuser.com/v0/account/balances` with `Authorization: Bearer $ACCESS_TOKEN`. Entries with `"source": "private"` are `intents.far` balances, keyed by public token id (`imt:` prefix stripped).

SDK version used by the example solver:

```typescript
import {
  createIntentSignerNEP413,
  IntentsSDK,
  VersionedNonceBuilder,
} from "@defuse-protocol/intents-sdk";
import {
  AccountService,
  UserAuthService,
  OpenAPI,
} from "@defuse-protocol/one-click-sdk-typescript";

const signer = createIntentSignerNEP413({
  accountId: nearService.getIntentsAccountId(),
  signMessage: async (_payload, hash) => {
    const signature = await nearService.signMessage(hash);
    return {
      publicKey: signature.publicKey.toString(),
      signature: Buffer.from(signature.signature).toString("base64"),
    };
  },
});

const sdk = new IntentsSDK({ referral: "solver", env: "production" });
const { signed } = await sdk
  .intentBuilder()
  .setDeadline(new Date(Date.now() + 5 * 60_000))
  .setNonceRandomBytes(VersionedNonceBuilder.createTimestampedNonceBytes(new Date()))
  .buildAndSign(signer);

const auth = await UserAuthService.authenticate({ signedData: signed });
OpenAPI.TOKEN = auth.accessToken;

const publicTokenIds = ["nep141:wrap.near", "nep141:usdt.tether-token.near"];
const response = await AccountService.getBalances(publicTokenIds);
const balances = new Map(response.balances.map(({ tokenId, available }) => [tokenId, available]));
```

Cache the token until `Date.now() + expiresIn * 1000 - 60_000`.

## Public vs confidential

| Public                                      | Confidential                                               |
| ------------------------------------------- | ---------------------------------------------------------- |
| `SOLVER_MODE=public`                        | `SOLVER_MODE=confidential`                                 |
| `wss://solver-relay-v2.chaindefuser.com/ws` | Private relay URL (Defuse team)                            |
| `intents.near`                              | `intents.far`                                              |
| `nep141:wrap.near`                          | `imt:<treasury>:nep141:wrap.near`                          |
| Deterministic nonce (demo)                  | Versioned nonce with salt                                  |
| On-chain balance query                      | 1Click balance query                                       |
| `quote_status` (optional guaranteed)        | `shield_status` with acks; `quote_status_extended` without |
| `signed_data`                               | `private_signed_data`                                      |

Solver Terms 5.2 and 10.1 apply equally to confidential flow; confidentiality does not limit Intents Technology's own access to transaction data.
