---
name: near-intents-market-makers
description: Covers running a NEAR Intents market maker (solver) - Partner Portal onboarding, the Message Bus / solver relay (wss://solver-relay-v2.chaindefuser.com/ws and JSON-RPC /rpc), subscribe to quote / quote_status / auction / quote_status_extended / quote_lb, quote_response with a signed NEP-413 token_diff, guaranteed delivery with instance_id and acknowledge, confidential solving on intents.far (imt: assets, private_signed_data, versioned nonces), shielding liquidity, HOT to Omni migration, and Solver Terms obligations. Use when building or debugging a solver or quoting bot.
---

# NEAR Intents Market Makers (Solvers)

A market maker (solver) holds inventory inside the Verifier contract (`intents.near`), listens for swap quote requests on the Message Bus, prices them, and answers with a signed `token_diff` intent. If the user picks that quote, the Message Bus pairs the user's signed intent with the solver's and submits both to the Verifier, where they settle atomically on-chain.

Related skills: `near-intents` (overview), `near-intents-verifier-contract` (intent types, signing standards, nonces, deposits, balances), `near-intents-1click-api` (used for shielding liquidity and HOT-to-Omni deposits), `near-intents-devkit` (`@defuse-protocol/intents-sdk`).

## Mental model

1. A distribution channel (1Click, a frontend) sends a quote request to the Message Bus.
2. The bus broadcasts it to connected solvers as a `quote` event (`quote_id`, token pair, `exact_amount_in` or `exact_amount_out`, `min_deadline_ms`, `min_wait_ms`/`max_wait_ms`).
3. The solver signs a `token_diff` from its own perspective: positive = tokens it receives, negative = tokens it gives. It sends `quote_response` with `quote_output` and `signed_data`.
4. The relay re-simulates the quote, runs a short auction, and returns the best quotes to the requester.
5. On selection, the relay may push an `auction` event (you won), then submits the matched intents to `intents.near`. `quote_status` (and `quote_status_extended`) tells you it settled.

The protocol works without the bus: frontends can use other quoting mechanisms, and solvers can index NEAR directly for intents to fill.

## Endpoints, contracts, auth

| Item                   | Value                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| WebSocket (solver API) | `wss://solver-relay-v2.chaindefuser.com/ws`                                                                      |
| WebSocket auth         | `Authorization: Bearer <PARTNER_JWT>` on the handshake                                                           |
| Optional query param   | `?instance_id=<1-64 chars [A-Za-z0-9_-]>` (guaranteed delivery, `auction` routing)                               |
| JSON-RPC               | `POST https://solver-relay-v2.chaindefuser.com/rpc` (`quote`, `publish_intent`, `publish_intents`, `get_status`) |
| JSON-RPC auth          | `X-API-Key: <JWT>`                                                                                               |
| Public Verifier        | `intents.near` (signed payload `recipient`)                                                                      |
| Confidential Verifier  | `intents.far` (private relay, URL from the Defuse team)                                                          |
| Onboarding             | https://partners.near-intents.org (API key, KYC/KYB)                                                             |
| Reference solver       | https://github.com/defuse-protocol/near-intents-amm-solver                                                       |

A gRPC `SolverService` (`ListenEvents`, `TraverseEvents`, `Solve`) also exists; it is an advanced transport available on request from the Defuse team. Use the WebSocket otherwise.

## Onboarding checklist

1. Request a Partner JWT at the Partner Portal and complete KYC/KYB. Accept the Solver Terms.
2. Have a NEAR mainnet account and an ed25519 key.
3. Register the signing key on the Verifier: `add_public_key` on `intents.near` (1 yoctoNEAR deposit). See `references/quickstart.md`.
4. Deposit both tokens of every pair you quote into `intents.near` (for example via near.com).
5. Connect, subscribe, quote. Refresh balances (`mt_batch_balance_of`) on a timer and after every fill.

## Streams

| Stream                  | Purpose                                                                   | Guaranteed delivery |
| ----------------------- | ------------------------------------------------------------------------- | ------------------- |
| `quote`                 | Inbound quote requests to answer with `quote_response`                    | No                  |
| `quote_lb`              | Load-balanced `quote`: each request goes to one of your connections       | No                  |
| `quote_status`          | Your quote settled: `quote_hash`, `intent_hash`, `tx_hash`                | Yes                 |
| `quote_status_extended` | `quote_ready_to_settle`, `quote_settle_failed`, `quote_settle_successful` | No                  |
| `auction`               | You won: winning `quote_id`, before settlement                            | No                  |
| `shield_status`         | Confidential unshield notifications                                       | Yes                 |

`subscribe` params: `[stream, filters?, guaranteed?]`. Filters: `{ tokens_in: string[], tokens_out: string[] }` (ANDed; empty array = no restriction).

## Minimal TypeScript solver

Uses `ws`, `near-api-js`, `bs58`. `price()` is your strategy hook: return the amount you give (exact-in) or want (exact-out) as a `bigint`, or `null` to skip. It must only quote what your `intents.near` balance can cover. The NEP-413 hash below is the standard Borsh layout (tag `2^31 + 413`, message, 32-byte nonce, recipient, no callback) and was checked against the signed examples in the Verifier docs.

```typescript
import WebSocket from "ws";
import { KeyPair } from "near-api-js";
import bs58 from "bs58";
import { appendFileSync } from "fs";
import { createHash, randomBytes } from "crypto";

const ACCOUNT_ID = process.env.NEAR_ACCOUNT_ID!;
const keyPair = KeyPair.fromString(process.env.NEAR_PRIVATE_KEY as `ed25519:${string}`);
const TOKENS = ["nep141:usdt.tether-token.near", "nep141:wrap.near"];
const DEADLINE_EXTRA_MS = 5_000;

interface QuoteRequest {
  quote_id: string;
  defuse_asset_identifier_in: string;
  defuse_asset_identifier_out: string;
  exact_amount_in?: string;
  exact_amount_out?: string;
  min_deadline_ms: number;
}

declare function price(
  tokenIn: string,
  tokenOut: string,
  amount: bigint,
  exactIn: boolean,
): bigint | null;

function borshString(s: string): Buffer {
  const bytes = Buffer.from(s, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32LE(bytes.length);
  return Buffer.concat([len, bytes]);
}

function nep413Hash(message: string, nonce: Buffer, recipient: string): Buffer {
  const tag = Buffer.alloc(4);
  tag.writeUInt32LE(2 ** 31 + 413);
  const data = Buffer.concat([
    tag,
    borshString(message),
    nonce,
    borshString(recipient),
    Buffer.from([0]),
  ]);
  return createHash("sha256").update(data).digest();
}

const ws = new WebSocket("wss://solver-relay-v2.chaindefuser.com/ws", {
  headers: { Authorization: `Bearer ${process.env.PARTNER_JWT}` },
});
const subscribeIds = new Map<number, string>([
  [1, "quote"],
  [2, "quote_status"],
]);
const streams = new Map<string, string>();
let nextId = 3;

ws.on("open", () => {
  ws.send(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "subscribe",
      params: ["quote", { tokens_in: TOKENS, tokens_out: TOKENS }],
    }),
  );
  ws.send(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "subscribe", params: ["quote_status"] }));
});

ws.on("message", (raw) => {
  const msg = JSON.parse(raw.toString());
  if (subscribeIds.has(msg.id) && typeof msg.result === "string") {
    streams.set(msg.result, subscribeIds.get(msg.id)!);
    return;
  }
  if (msg.error) return console.error(msg.id, msg.error);
  if (msg.method !== "event") return;
  const stream = streams.get(msg.params.subscription);
  if (stream === "quote") onQuote(msg.params.data);
  if (stream === "quote_status")
    appendFileSync("fills.jsonl", JSON.stringify({ ...msg.params.data, at: Date.now() }) + "\n");
});

function onQuote(q: QuoteRequest) {
  const exactIn = q.exact_amount_in !== undefined;
  const fixed = BigInt(exactIn ? q.exact_amount_in! : q.exact_amount_out!);
  const quoted = price(q.defuse_asset_identifier_in, q.defuse_asset_identifier_out, fixed, exactIn);
  if (quoted === null) return;
  const amountIn = exactIn ? fixed : quoted;
  const amountOut = exactIn ? quoted : fixed;

  const message = JSON.stringify({
    signer_id: ACCOUNT_ID,
    deadline: new Date(Date.now() + q.min_deadline_ms + DEADLINE_EXTRA_MS).toISOString(),
    intents: [
      {
        intent: "token_diff",
        diff: {
          [q.defuse_asset_identifier_in]: amountIn.toString(),
          [q.defuse_asset_identifier_out]: `-${amountOut}`,
        },
      },
    ],
  });
  const nonce = randomBytes(32);
  const { signature } = keyPair.sign(nep413Hash(message, nonce, "intents.near"));

  ws.send(
    JSON.stringify({
      jsonrpc: "2.0",
      id: nextId++,
      method: "quote_response",
      params: [
        {
          quote_id: q.quote_id,
          quote_output: exactIn
            ? { amount_out: amountOut.toString() }
            : { amount_in: amountIn.toString() },
          signed_data: {
            standard: "nep413",
            payload: { message, nonce: nonce.toString("base64"), recipient: "intents.near" },
            signature: `ed25519:${bs58.encode(signature)}`,
            public_key: keyPair.getPublicKey().toString(),
          },
        },
      ],
    }),
  );
}
```

Production additions: reconnect with backoff (503 is routine), guaranteed delivery on `quote_status` with a stable `instance_id` (`references/guaranteed-delivery.md`), inventory reservation on `auction`, and the "not quoting" responses (`NO_LIQUIDITY`, `INSUFFICIENT_AMOUNT`, `UNEXPECTED_ERROR`).

## Why quotes get dropped silently

`quote_response` returning `"OK"` only means the response entered the auction. The relay re-simulates and drops (no error returned) any quote where:

- The signed output delta does not equal `quote_output` amounts. Event amounts are already net of the protocol fee; never deduct it again.
- The signed `deadline` is earlier than `min_deadline_ms` from now (`expires before the requested min deadline`).
- The nonce was already seen for `signer_id:nonce` (including a quote you cancelled without the on-chain cancellation).
- The `token_diff` has other than one or two deltas (`unexpected number of deltas for a quote`).

A response after the auction closed returns JSON-RPC `-32603` with a message containing `quote not found or already finished`. `-32603` is shared with other relay errors; match the message text.

## Auction timing

- Top-level auction (`protocol_fee_included` absent/false): `min_wait_ms` floored to 300ms, then about 300ms grace.
- Router sub-leg (`protocol_fee_included: true`, often `partner_id: router-solver`): no floor, about 50ms grace. FastQuote legs often use `min_wait_ms: 1`, so the accept window is about 51ms end to end.
- `max_wait_ms` always closes the auction.

## Confidential solving (intents.far)

Quote against shielded `imt:` balances on a private NEAR fork (FAR) via a separate private relay (same Partner JWT, URL from the Defuse team).

- Asset IDs: `imt:51e8f94d77b5e90dc9852ca6113771e11e8382ce69473a75e313e41665de7cbe:nep141:wrap.near`.
- Sign the swap with `recipient: "intents.far"` and a versioned nonce: `VersionedNonceBuilder.encodeNonce(Buffer.from("e110f317", "hex"), deadline)`.
- Respond with `private_signed_data: { swap, shield?, recover?, solver_id? }`. A `shield` without `recover` is rejected. `recover` shares the swap's nonce.
- Subscribe to `quote_status_extended` (no ack) and `shield_status` with guaranteed delivery (ack). Release funds only on `quote_settle_successful`.
- Shield/unshield liquidity through 1Click (`depositType: INTENTS` -> `recipientType: CONFIDENTIAL_INTENTS`) or near.com. Read balances with `GET /v0/account/balances` and a User-Session token; there is no public RPC for `intents.far`.

Details: `references/confidential-intents.md`.

## Other gotchas

- WebSocket auth is `Authorization: Bearer`; JSON-RPC auth is `X-API-Key`. Handshake failures come back as HTTP errors: 401 no JWT, 403 not provisioned as solver, 400 bad `instance_id`, 503 rebalancing (reconnect), 429 per-solver connection cap.
- Keep one live connection per `instance_id`. Subscriptions die with the connection; re-subscribe after reconnect.
- The relay keeps no fill history. Persist `quote_hash`, `intent_hash`, `tx_hash` yourself.
- The AMM example's deterministic reserve-hash nonce is a demo shortcut (caps throughput near 1 swap per second and collides across live quotes). Use a unique nonce per quote.
- Limit-order requests and `delayed` legs go only to allowlisted solvers; `trusted_metadata` only to trusted solvers. Missing flow is expected, not a bug.
- Use `params.metadata.upstream_partner_id === "1click"` (relay-set, unforgeable) to identify 1Click flow.
- BNB Chain, Polygon, and Avalanche tokens now quote as Omni `nep141:...omdep.near` IDs. Old HOT `nep245:v2_1.omni.hot.tg:...` balances cannot fill them; see `references/hot-to-omni.md`.
- A selected quote is firm: no fading, last look, or re-quotes (Solver Terms 6.3/6.4).

## References

| File                                  | Read when                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `references/quickstart.md`            | Onboarding, env config, `add_public_key`, deposits, running the AMM example                                             |
| `references/message-bus-websocket.md` | Exact WebSocket methods, event shapes, filters, connection errors, rejection rules, timing                              |
| `references/message-bus-rpc.md`       | JSON-RPC `quote`, `publish_intent(s)`, `get_status` and statuses                                                        |
| `references/guaranteed-delivery.md`   | `instance_id`, guaranteed `quote_status`/`shield_status`, `acknowledge`, replay, limits, errors                         |
| `references/example-solver.md`        | AMM solver architecture, intent assembly/signing, nonce strategy, balance refresh                                       |
| `references/confidential-intents.md`  | Private relay, `imt:` IDs, versioned nonces, `private_signed_data`, memo encryption, shielding liquidity, balance reads |
| `references/hot-to-omni.md`           | Migrating HOT balances to Omni asset IDs                                                                                |
| `references/solver-terms.md`          | Key obligations: KYC/KYB, good-faith quoting, firm quotes, prohibited conduct, records, incidents                       |
