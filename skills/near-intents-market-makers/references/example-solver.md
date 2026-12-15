# Example AMM Solver Walkthrough

Source: https://docs.near-intents.org/integration/market-makers/example.md, https://docs.near-intents.org/integration/verifier-contract/intent-types-and-execution.md, https://docs.near-intents.org/integration/verifier-contract/signing-intents.md

Repository: https://github.com/defuse-protocol/near-intents-amm-solver (setup in `quickstart.md`).

## Architecture

| Service              | File                                           | Responsibility                                       |
| -------------------- | ---------------------------------------------- | ---------------------------------------------------- |
| WebSocket connection | `src/services/websocket-connection.service.ts` | Connects to the bus, subscribes, routes messages     |
| Quoter               | `src/services/quoter.service.ts`               | Evaluates requests, prices, builds and signs intents |
| Cron                 | `src/services/cron.service.ts`                 | Refreshes Verifier balances every 15 seconds         |

Configuration lives in `src/configs/` (tokens, margins, WebSocket URLs, and more).

## Connect and subscribe

On connect it subscribes to `quote` (filtered to the configured pair) and `quote_status`.

```typescript
import WebSocket from "ws";

const tokens = [`nep141:${process.env.AMM_TOKEN1_ID}`, `nep141:${process.env.AMM_TOKEN2_ID}`];

const ws = new WebSocket("wss://solver-relay-v2.chaindefuser.com/ws", {
  headers: {
    Authorization: `Bearer ${process.env.PARTNER_JWT}`,
  },
});

ws.onopen = () => {
  ws.send(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "subscribe",
      params: ["quote", { tokens_in: tokens, tokens_out: tokens }],
    }),
  );

  ws.send(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "subscribe",
      params: ["quote_status"],
    }),
  );
};
```

## Processing a quote request

```typescript
interface IQuoteRequestData {
  quote_id: string;
  defuse_asset_identifier_in: string;
  defuse_asset_identifier_out: string;
  exact_amount_in?: string;
  exact_amount_out?: string;
  min_deadline_ms: number;
}
```

If the pair matches, the quoter:

1. Validates the deadline (rejects unreasonable timeframes).
2. Checks reserves for both tokens.
3. Prices with a constant-product AMM formula plus the configured margin.
4. Builds and signs a `token_diff` intent with the configured NEAR key.

## The token_diff intent

Net token changes from the solver's perspective: positive = received, negative = given.

```typescript
{
  intent: "token_diff",
  diff: {
    "nep141:usdc.near": "1000",
    "nep141:usdt.near": "-1000",
  }
}
```

Quote-event amounts are already net of the protocol fee. Build the diff from `exact_amount_in` / `exact_amount_out` as given; do not deduct the fee. A mismatch between the signed output delta and the quoted amount gets the quote dropped.

In a batch, `token_diff` totals must sum to zero per token or the whole batch fails; the bus pairs the user's diff with yours. Intent semantics: `near-intents-verifier-contract` skill.

## Assembly and signing

```typescript
import bs58 from "bs58";

interface IMessage {
  signer_id: string;
  deadline: string;
  intents: { intent: "token_diff"; diff: Record<string, string> }[];
}

const message: IMessage = {
  signer_id: nearService.getIntentsAccountId(),
  deadline: new Date(Date.now() + quoteDeadlineMs).toISOString(),
  intents: [
    {
      intent: "token_diff",
      diff: {
        [params.defuse_asset_identifier_in]: params.exact_amount_in
          ? params.exact_amount_in
          : amount,
        [params.defuse_asset_identifier_out]: `-${
          params.exact_amount_out ? params.exact_amount_out : amount
        }`,
      },
    },
  ],
};
```

Signed with NEP-413:

```typescript
const messageStr = JSON.stringify(message);
const nonce = currentState.nonce;
const recipient = intentsContract;

const quoteHash = serializeIntent(messageStr, recipient, nonce, "nep413");

const signature = await nearService.signMessage(quoteHash);
```

`serializeIntent` is a helper inside the repo (not shown in the docs). It produces the NEP-413 hash: SHA-256 of the Borsh encoding of `u32 tag = 2^31 + 413`, then `{ message: string, nonce: [u8; 32], recipient: string, callbackUrl: Option<string> }`. A standalone version (verified against the signed examples in the Verifier docs) is in the SKILL.md minimal solver (`nep413Hash`).

NEP-413 `signed_data` fields:

| Field               | Value                                               |
| ------------------- | --------------------------------------------------- |
| `standard`          | `"nep413"`                                          |
| `payload.recipient` | `intents.near` (prevents replay on other contracts) |
| `payload.nonce`     | Base64 of 32 bytes                                  |
| `payload.message`   | JSON string with `signer_id`, `deadline`, `intents` |
| `public_key`        | `ed25519:` + base58                                 |
| `signature`         | `ed25519:` + base58 of the 64-byte signature        |

The registered key must be on the Verifier for `signer_id` (`add_public_key`). Ed25519 public keys are 32 bytes, signatures 64 bytes.

## Nonces

The example derives the nonce from the current reserves so it changes only after a trade settles:

```typescript
import { createHash } from "crypto";

const generateDeterministicNonce = (input: string): string => {
  const hash = createHash("sha256");
  hash.update(input);
  return hash.digest("base64");
};

const nonce = generateDeterministicNonce(`reserves:${reserves.join(":")}`);
```

This avoids fetching the contract salt per request, and is recomputed whenever the cron refreshes balances. It is a demo shortcut, not a production default:

- The relay caches `signer_id:nonce`. Two live quotes with the same nonce: the second is rejected.
- A nonce you quoted then cancelled without submitting the on-chain cancellation intent is burned.
- Throughput is capped at roughly 1 swap per second.

Production: a unique nonce per quote (incrementing counter, pending-submission tracking, or several signing accounts in parallel). To invalidate an outstanding quote, consume its nonce. Confidential intents require versioned nonces (`confidential-intents.md`).

Doc ambiguity: the Verifier page describes the nonce as `[4-byte salt][28 bytes unique]` with the salt from `current_salt` / `simulate_intents`, while the public example uses an unsalted 32-byte SHA-256 digest and says it avoids fetching the salt. Both appear in official docs; confirm with the `near-intents-verifier-contract` skill before choosing.

Ensure the Verifier balance covers the tokens you offer, or the intent fails.

## quote_response

```typescript
const quoteResp: IQuoteResponseData = {
  quote_id: params.quote_id,
  quote_output: {
    amount_in: params.exact_amount_out ? amount : undefined,
    amount_out: params.exact_amount_in ? amount : undefined,
  },
  signed_data: {
    standard: "nep413",
    payload: {
      message: messageStr,
      nonce,
      recipient,
    },
    signature: `ed25519:${bs58.encode(signature.signature)}`,
    public_key: `ed25519:${bs58.encode(signature.publicKey.data)}`,
  },
};

const request = {
  id: this.requestCounter++,
  jsonrpc: "2.0",
  method: "quote_response",
  params: [quoteResp],
};
ws.send(JSON.stringify(request));
```

`quote_id` links the response to the request. Exact-in requests get `amount_out` (what the solver gives); exact-out requests get `amount_in` (what it wants).

## Monitoring settlements

```typescript
switch (subscription.eventKind) {
  case RelayEventKind.QUOTE:
    this.processQuote(req.params.data, req.params.metadata);
    break;
  case RelayEventKind.QUOTE_STATUS:
    this.processQuoteStatus(req.params.data);
    break;
}
```

```typescript
private async processQuoteStatus(data: IPublishedQuoteData) {
  const quote = this.cacheService.get(data.quote_hash);

  if (!quote) {
    return;
  }

  await this.quoterService.updateCurrentState();
}
```

`data` is `{ quote_hash, intent_hash, tx_hash }`. The example only refreshes balances; a production solver must persist each settlement, since the relay keeps no fill history.

## Balances

The cron calls `mt_batch_balance_of` on `intents.near` every 15 seconds for current reserves, and the settlement handler triggers an immediate refresh after each fill.

## Customization

- Replace `getAmountOut` / `getAmountIn` in the quoter with your own pricing (external price APIs, order books, spread models).
- Add more token pairs in config.
- Position limits, minimum trade sizes, maximum exposure, rate limits.
- TEE mode for production (`TEE_ENABLED`; see the repo README).
