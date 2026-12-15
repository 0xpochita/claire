# Guaranteed Delivery

Source: https://docs.near-intents.org/integration/market-makers/message-bus/guaranteed-delivery.md, https://docs.near-intents.org/integration/market-makers/message-bus/websocket.md

Early access: live in production, but no solver had exercised it when documented. Report missing messages, duplicate floods, or subscribe errors in the shared support channels.

Without it, `quote_status` events published while your WebSocket is down are lost. With it, the relay keeps a per-instance server-side queue, holds events while you are offline, and replays them when you reconnect, for up to 7 days. Available on `quote_status` and `shield_status` only.

## Opt in

Requires an authenticated (Partner JWT) solver connection.

### 1. Connect with `instance_id`

```
wss://solver-relay-v2.chaindefuser.com/ws?instance_id=<INSTANCE_ID>
```

- The queue is `QS_<partner_id>_<instance_id>`, scoped to your solver account, so other solvers' ids never collide.
- Use a fixed value from deploy config (`prod-1`, `prod-2`), not a random value per start. A new value gives a new, empty queue.
- One value per instance. Two instances sharing an id fight over one queue; each message goes to only one of them, arbitrarily.
- One live connection per id. Do not open two for redundancy.
- The same `instance_id` routes `auction` win notifications across reconnects.
- Format: 1-64 characters of `[A-Za-z0-9_-]` (otherwise HTTP 400 on the handshake).

### 2. Subscribe with the guaranteed flag

Third positional param `true`; filters (second param) must be empty. Replaces any existing plain `quote_status` subscribe.

```typescript
import WebSocket from "ws";

const ws = new WebSocket("wss://solver-relay-v2.chaindefuser.com/ws?instance_id=<INSTANCE_ID>", {
  headers: { Authorization: `Bearer ${process.env.PARTNER_JWT}` },
});

ws.on("open", () => {
  ws.send(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "subscribe",
      params: ["quote_status", null, true],
    }),
  );
});
```

Response: `{ "jsonrpc": "2.0", "id": 1, "result": "<subscription-id>" }`.

### 3. Acknowledge every message, then process

Events carry `seq`:

```json
{
  "jsonrpc": "2.0",
  "method": "event",
  "params": {
    "subscription": "<subscription-id>",
    "data": { "quote_hash": "...", "intent_hash": "...", "tx_hash": "..." },
    "seq": 12345
  }
}
```

Acknowledge request: `{ "jsonrpc": "2.0", "id": <unique>, "method": "acknowledge", "params": [<subscription-id>, <seq>] }`.

Redelivery fires after 5 seconds, which is too short for settlement logic: persist or queue locally, acknowledge, then do the work. Deduplicate by `seq` or `quote_hash`; reconnects cause redeliveries.

```typescript
const seen = new Set<number>();
let subscriptionId: string | undefined;

function handleMessage(ws: WebSocket, raw: WebSocket.RawData) {
  const msg = JSON.parse(raw.toString());

  if (msg.result && msg.id === 1) {
    subscriptionId = msg.result;
    return;
  }

  if (msg.params?.subscription !== subscriptionId) return;
  const { seq, data } = msg.params;

  ws.send(
    JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "acknowledge",
      params: [subscriptionId, seq],
    }),
  );

  if (seen.has(seq)) return;
  seen.add(seq);

  handleQuoteStatus(data);
}

ws.on("message", (raw) => handleMessage(ws, raw));
```

`seen` and `subscriptionId` live at module scope so they survive reconnects. Bound `seen` in production (LRU or time window).

## After a reconnect

A subscription lives only as long as its connection. Re-send `subscribe` on every connect; you get a new subscription id and must ack with it. On re-subscribe the relay replays the backlog in one burst: everything published while offline plus anything sent but not acknowledged before the drop.

```typescript
function connect() {
  const ws = new WebSocket("wss://solver-relay-v2.chaindefuser.com/ws?instance_id=<INSTANCE_ID>", {
    headers: { Authorization: `Bearer ${process.env.PARTNER_JWT}` },
  });

  ws.on("open", () => {
    ws.send(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "subscribe",
        params: ["quote_status", null, true],
      }),
    );
  });

  ws.on("message", (raw) => handleMessage(ws, raw));

  ws.on("close", () => setTimeout(connect, 1000));
}

connect();
```

## shield_status

Same mechanics on the confidential private relay: `subscribe` with `["shield_status", null, true]`, then ack `[params.subscription, params.seq]`. `quote_status_extended` is never acknowledged. See `confidential-intents.md`.

## Limits

| Property                         | Value                                                              |
| -------------------------------- | ------------------------------------------------------------------ |
| Redelivery window (ack deadline) | 5 seconds                                                          |
| Max unacknowledged in flight     | 256 (delivery pauses until you catch up)                           |
| Retention / max offline          | Up to 7 days                                                       |
| Queue expiry                     | Dropped after 7 days idle                                          |
| First opt-in                     | Not retroactive; tracking starts at the first guaranteed subscribe |

The backlog is transient, not a durable history. Persist your own fill ledger.

## Errors

Subscribe rejected:

| Error                                                                     | Cause                                                                   |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `guaranteed delivery needs instance_id to be specified`                   | No `instance_id` query parameter                                        |
| `guaranteed delivery needs an authenticated partner`                      | Connection not authenticated with a Partner JWT                         |
| `guaranteed delivery is only available on quote_status and shield_status` | `guaranteed: true` on another stream, including `quote_status_extended` |

Acknowledge:

| Error                                                                            | Cause / action                                                                                                                                            |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no pending message with seq N`                                                  | Double-ack or ack from before a reconnect. Harmless; do not retry or alert                                                                                |
| `subscription '...' not found`                                                   | Old subscription id after reconnect. Re-subscribe and ack with the new id                                                                                 |
| `acknowledge is only supported for quote_status and shield_status subscriptions` | WebSocket: subscription id belongs to another stream. HTTP JSON-RPC returns `acknowledge is only supported on the quote_status and shield_status streams` |
