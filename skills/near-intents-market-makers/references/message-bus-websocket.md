# Message Bus WebSocket (Solver API)

Source: https://docs.near-intents.org/integration/market-makers/message-bus/websocket.md, https://docs.near-intents.org/integration/market-makers/message-bus/introduction.md

**Endpoint:** `wss://solver-relay-v2.chaindefuser.com/ws` (optional `?instance_id=<id>`)

All messages are JSON-RPC 2.0. Requests you send: `subscribe`, `unsubscribe`, `quote_response`, `acknowledge`. Notifications you receive: method `event` (all streams except `auction`) and method `auction`.

## Authentication

Partner JWT as a handshake header. Not `X-API-Key` (that is only for the HTTP RPC endpoint).

```
Authorization: Bearer <your_partner_jwt>
```

### Connection errors

The handshake is validated before the upgrade, so rejections are plain HTTP errors:

| HTTP | Message                                                         | Cause / action                                                            |
| ---- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 401  | `authentication required`                                       | No Partner JWT on the handshake                                           |
| 403  | `forbidden: solver JWT required`                                | JWT valid but not provisioned as a solver                                 |
| 400  | `invalid instance_id: must be 1-64 characters of [A-Za-z0-9_-]` | Malformed `instance_id`                                                   |
| 503  | `server is rebalancing, please reconnect`                       | Load shedding across pods. Reconnect with backoff; routine, not an outage |
| 429  | `connection limit reached for solver '<id>': <n>`               | Over per-solver connection cap. Close idle connections first              |

Keep one live connection per `instance_id`.

## Streams

| Stream                  | Purpose                                                                                              | Guaranteed delivery |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ------------------- |
| `quote`                 | Inbound quote requests; answer with `quote_response`                                                 | No                  |
| `quote_status`          | One of your quotes settled: `quote_hash`, `intent_hash`, `tx_hash`                                   | Yes                 |
| `auction`               | You won an auction: winning `quote_id`, before settlement                                            | No                  |
| `quote_status_extended` | Settlement lifecycle events                                                                          | No                  |
| `shield_status`         | Confidential (un)shield notifications (see `confidential-intents.md`)                                | Yes                 |
| `quote_lb`              | Load-balanced `quote`: each matching request goes to a single one of your connections instead of all | No                  |

Only `quote_status` and `shield_status` support guaranteed delivery and `acknowledge`. The other four are fire-and-forget: events published while you are disconnected are lost, with no queryable history.

## subscribe

| Param       | Type    | Required | Notes                                                                                                |
| ----------- | ------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `params[0]` | string  | yes      | `"quote"`, `"quote_status"`, `"auction"`, `"quote_status_extended"`, `"shield_status"`, `"quote_lb"` |
| `params[1]` | object  | no       | Quote filters. Omit, `null`, or `{}` = no filter                                                     |
| `params[2]` | boolean | no       | `guaranteed` (see `guaranteed-delivery.md`)                                                          |

Filter fields (set fields are ANDed; empty array = no restriction on that field):

| Field        | Type     | Keeps the quote if                           |
| ------------ | -------- | -------------------------------------------- |
| `tokens_in`  | string[] | `defuse_asset_identifier_in` is in the list  |
| `tokens_out` | string[] | `defuse_asset_identifier_out` is in the list |

For guaranteed `quote_status`, leave filters empty (`null` or `{}`).

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "subscribe",
  "params": [
    "quote",
    {
      "tokens_in": ["nep141:usdt.tether-token.near", "nep141:wrap.near"],
      "tokens_out": ["nep141:usdt.tether-token.near", "nep141:wrap.near"]
    }
  ]
}
```

Cross-chain assets are still `nep141:` IDs on the bus, e.g. `nep141:eth-0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48.omft.near`, `nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near`.

Response: `{ "jsonrpc": "2.0", "id": 1, "result": "00000000-0000-0000-0000-000000000000" }`. `result` is the subscription ID; events carry it in `params.subscription`. Map request `id` to stream name to route events.

## unsubscribe

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "unsubscribe",
  "params": ["00000000-0000-0000-0000-000000000000"]
}
```

Response `result: "OK"`.

## quote events

```json
{
  "jsonrpc": "2.0",
  "method": "event",
  "params": {
    "subscription": "00000000-0000-0000-0000-000000000000",
    "data": {
      "quote_id": "00000000-0000-0000-0000-000000000000",
      "defuse_asset_identifier_in": "nep141:ft1.near",
      "defuse_asset_identifier_out": "nep141:ft2.near",
      "exact_amount_in": "1000",
      "min_deadline_ms": 60000,
      "min_wait_ms": 1900,
      "max_wait_ms": 3000,
      "protocol_fee_included": false
    },
    "metadata": {
      "partner_id": "example-partner",
      "upstream_partner_id": "1click",
      "quote_timestamp": "2026-11-25T08:00:00.000Z"
    }
  }
}
```

| `data` field                            | Meaning                                                          |
| --------------------------------------- | ---------------------------------------------------------------- |
| `quote_id`                              | Auction id; echo in `quote_response`                             |
| `defuse_asset_identifier_in` / `_out`   | Token pair (user gives `in`, receives `out`)                     |
| `exact_amount_in` or `exact_amount_out` | Fixed side; exactly one is present                               |
| `min_deadline_ms`                       | Minimum validity your signed offer must support                  |
| `min_wait_ms` / `max_wait_ms`           | Auction window (set by requester or router; you do not set them) |
| `protocol_fee_included`                 | `true` typically means a router sub-leg with a shorter window    |

**Amounts are already net of the protocol fee.** The relay subtracts the fee from `exact_amount_in` (or grosses up `exact_amount_out`) before broadcasting. Build the `token_diff` from these amounts verbatim and never deduct the fee again, otherwise the quote is silently dropped.

### Request provenance (`params.metadata`)

Set by the relay and not forgeable by clients; safe for pricing or risk rules.

| Field                 | Meaning                                                                           |
| --------------------- | --------------------------------------------------------------------------------- |
| `partner_id`          | Partner that submitted the request                                                |
| `upstream_partner_id` | `1click` when routed through the 1Click router; absent for direct bus integrators |
| `quote_timestamp`     | Always set                                                                        |

`trusted_metadata` (limit-order `purpose`, settlement constraints, router bookkeeping) is forwarded only to trusted solvers and stripped for others.

Gated flow (contact the Defuse team to be added):

- Limit-order requests (`purpose: limit_order`) only go to solvers on `LIMIT_ORDER_SOLVER_WHITELIST`. An empty whitelist blocks everyone.
- Requests carrying the `delayed` flag (being asked for a leg last) only go to an allowlist.

### Auction timing

1. Auction starts when the relay publishes the request.
2. `0 -> min_wait_ms`: responses collected, no early close.
3. After `min_wait_ms`, if any responses exist, the relay may close after a short grace period.
4. At `max_wait_ms` it always closes.
5. After close, the quote is removed. A later `quote_response` returns JSON-RPC `-32603` with a message containing `quote not found or already finished` (prefixed `quote_id '<id>':`). `-32603` is also used for every other unmatched relay error; match on message text.

| Request kind      | Recognize by                                                      | Effective window                                                                                 |
| ----------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Top-level auction | `protocol_fee_included` absent or `false`                         | `min_wait_ms` floored to at least 300ms, then up to about 300ms grace if results exist           |
| Router sub-leg    | `protocol_fee_included: true` (often `partner_id: router-solver`) | No 300ms floor; about 50ms grace. FastQuote legs often use `min_wait_ms: 1`, so about 51ms total |

When responses arrive quickly, auctions often end near `min_wait_ms + grace`. FastQuote legs need end-to-end latency well under 50ms; a 50ms WebSocket round trip alone misses the window.

## quote_response

Requires a unique JSON-RPC `id`.

| Param                     | Type     | Required          | Notes                                                                                                        |
| ------------------------- | -------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `quote_id`                | string   | yes               | From the event                                                                                               |
| `quote_output.amount_out` | string   | for exact-in      | Amount you give                                                                                              |
| `quote_output.amount_in`  | string   | for exact-out     | Amount you want                                                                                              |
| `quote_output.type`       | string   | no                | Omit for a priced offer. `NO_LIQUIDITY`, `INSUFFICIENT_AMOUNT`, `UNEXPECTED_ERROR` to answer without signing |
| `signed_data`             | object   | for priced offers | Signed intent, same format as `publish_intent` (`message-bus-rpc.md`). Omit when `type` is set               |
| `other_quote_hashes`      | string[] | no                | Other quotes needed to fulfill this intent                                                                   |

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "quote_response",
  "params": [
    {
      "quote_id": "00000000-0000-0000-0000-000000000000",
      "quote_output": { "amount_out": "300" },
      "signed_data": {
        "standard": "nep413",
        "payload": {
          "recipient": "intents.near",
          "nonce": "Vij2xgAlKBKzAEiS6N1S/hcQLaHzX2s1fNKhBDblXT4=",
          "message": "{\"deadline\":\"2024-10-14T12:53:40.000Z\",\"intents\":[{\"intent\":\"token_diff\",\"diff\":{\"nep141:ft2.near\":\"-300\",\"nep141:ft1.near\":\"500\"}}],\"signer_id\":\"solver.near\"}"
        },
        "public_key": "ed25519:C3jXhkGhEx88Gj7XKtUziJKXEBMRaJ67bWFkxJikVxZ2",
        "signature": "ed25519:WQXG37prMyT4f1vp6JSvamsjqDR5fSnDiinSPaCoq9sPcDgFGPRiMWX7csqqudDbzc8i6wrfpemgpVX2wQDmwww"
      }
    }
  ]
}
```

Response `{ "jsonrpc": "2.0", "id": 1, "result": "OK" }` means the response was accepted into the auction, not that it is valid or won. Watch `auction` for wins and `quote_status` for settlement.

### Why a signed quote is rejected

The relay re-simulates `signed_data` and derives `quote_hash` from the result. Failing quotes are dropped entirely with no per-quote error:

| Rule                                                                                                                             | Failure text                                                               |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Signed output delta must equal the `quote_output` amount (net of the fee already applied)                                        | `simulation output ... doesn't correspond to 'amount_in'` / `'amount_out'` |
| `deadline` must cover `min_deadline_ms`                                                                                          | `expires before the requested min deadline`                                |
| Nonce must be unused (cache keyed on `signer_id:nonce`; includes quoted-then-cancelled nonces without the on-chain cancellation) | rejected                                                                   |
| `token_diff` must have exactly one or two deltas                                                                                 | `unexpected number of deltas for a quote`                                  |

### Responding without a signed quote

Set `quote_output.type`, omit `signed_data`:

| `type`                | When                                                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NO_LIQUIDITY`        | Pair supported but no inventory now. Include estimated `amount_in`/`amount_out` and optionally `time_to_liquidity_ms` so the router keeps you in path exploration |
| `INSUFFICIENT_AMOUNT` | Amount below what you can quote                                                                                                                                   |
| `UNEXPECTED_ERROR`    | Pricing path failed; distinguishes an error from a decline                                                                                                        |

`type` lives in `quote_output`, and the estimate uses the usual `amount_in`/`amount_out` fields there. The docs do not show a full example or say where `time_to_liquidity_ms` goes.

Answering with an estimate keeps the solver visible to routing while temporarily out of inventory, instead of looking offline for that pair.

## quote_status events

```json
{
  "jsonrpc": "2.0",
  "method": "event",
  "params": {
    "subscription": "00000000-0000-0000-0000-000000000000",
    "data": {
      "quote_hash": "00000000000000000000000000000000",
      "intent_hash": "00000000000000000000000000000000",
      "tx_hash": "8yFNEk7GmRcM3NMJihwCKXt8ZANLpL2koVFWWH1MEEj"
    }
  }
}
```

With guaranteed delivery, `params` also carries `seq`. Without it, events during a disconnect are lost.

## quote_status_extended events

Fire-and-forget (no queue, no `seq`, no `acknowledge`). `guaranteed: true` here returns `guaranteed delivery is only available on quote_status and shield_status`.

```json
{
  "jsonrpc": "2.0",
  "method": "event",
  "params": {
    "subscription": "00000000-0000-0000-0000-000000000000",
    "data": {
      "event_type": "quote_settle_successful",
      "quote_hash": "00000000000000000000000000000000",
      "intent_hash": "00000000000000000000000000000000",
      "tx_hash": "8yFNEk7GmRcM3NMJihwCKXt8ZANLpL2koVFWWH1MEEj"
    }
  }
}
```

| `event_type`              | Sent when                                               | `tx_hash`                                        |
| ------------------------- | ------------------------------------------------------- | ------------------------------------------------ |
| `quote_ready_to_settle`   | Relay is about to submit the settlement tx              | Empty                                            |
| `quote_settle_failed`     | Submitting or waiting for the tx failed                 | Set if a hash exists; empty if send failed first |
| `quote_settle_successful` | Settled. `quote_status` is also sent for the same quote | Settlement tx hash                               |

`intent_hash` is the first intent in the settled batch. Events go only to the solver partner that owns the quote.

## auction events

Sent when one of your quotes wins, before settlement lands, so you can pre-reserve or hedge.

```json
{
  "jsonrpc": "2.0",
  "method": "auction",
  "params": {
    "subscription": "00000000-0000-0000-0000-000000000000",
    "data": "00000000-0000-0000-0000-000000000000"
  }
}
```

`data` is the winning `quote_id`. Notifications route to your `instance_id` (or the current connection if unset); set a stable `instance_id` to keep receiving them across reconnects.

## Persist your own fill history

`quote_status` uses in-memory storage: delivered once, then gone. `get_status` returns `NOT_FOUND_OR_NOT_VALID` after expiry/eviction, and there is no "list my fills" endpoint. Store `quote_hash`, `intent_hash`, `tx_hash` as each `quote_status` (and `shield_status` on the private relay) event arrives. Guaranteed delivery with a stable `instance_id` is the only replay path, retained up to 7 days.
