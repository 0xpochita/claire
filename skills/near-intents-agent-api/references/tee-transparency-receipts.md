# TEE attestation, transparency proofs and receipts

Source: https://docs.near-intents.org/integration/agent-api/tee.md, https://docs.near-intents.org/integration/agent-api/transparency.md, https://docs.near-intents.org/integration/agent-api/receipts.md

## TEE

The Agent API runs in an Intel TDX confidential VM on Google Cloud (open-source dstack). TLS terminates inside the VM.

- Inside: API server, Postgres on encrypted disk, encrypted backups (signed manifests `<object>.manifest.json`), WireGuard tunnel to `front-1` (VM publishes no ports), edge with geofence and TLS (Let's Encrypt cert obtained inside), ingress (host pinning, per-address rate limit), attestation and notary (`/tee/*`, signs transparency checkpoints), telemetry (Grafana Alloy; IPv4 redacted, Postgres `DETAIL` lines dropped).
- Not inside: agent funds (they are in each agent's wallet on NEAR Intents under the owner's policy).
- `front-1` forwards TLS ciphertext; it sees caller IP, host name, traffic size and timing, but cannot read or undetectably change HTTP. Keeps no access log.
- Source is not public yet: you can check which images run, not rebuild them.
- Keys come from a dstack KMS on a separate TDX VM. Contracts on Ethereum (owned by a DAO) list allowed compose hashes and OS images; changes count once about 13 minutes deep; new releases go through a 24-hour timelock; revocation is immediate for future key release only. The compose sets `key_provider` `kms` and pins `key_provider_id`. On Google Cloud the OS image identity comes from the vTPM.
- Geofence: connections from Cuba, Iran, North Korea, Syria, and the Crimea (incl. Sevastopol), Donetsk and Luhansk regions are refused before TLS completes (closed connection, not an HTTP error).

Public endpoints on the API host:

| Endpoint                                        | Returns                                                                                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /tee/info`                                 | `app_id`, `app_name`, `instance_id`, `compose_hash`, `os_image_hash`, `mr_aggregated`, `app_compose`                                                            |
| `GET /tee/attestation?nonce=<64 lowercase hex>` | Fresh TDX quote (`attestation`), `report_data`, `tls_cert_fingerprint`, `signing_address`, `signing_algo` (`ed25519`), `log_key`, `notary_key`, `request_nonce` |
| `GET /tee/notary`                               | `log_key`, `notary_key`, `signing_address`, latest `checkpoint`, `birth` quote                                                                                  |
| `GET /tee/witness`                              | Witness head (used by `fetchWitnessCheckpoint` with a fresh nonce)                                                                                              |

`/tee/info` and `/tee/attestation` may answer `503 {"error":"busy"}` with `Retry-After: 1`, or `502 {"error":"attestation_unavailable"}`. A bad `nonce` is `400`.

### Verify it yourself (curl, openssl, jq, xxd, base64, Docker)

```bash
HOST=api.agentsonintents.com
curl -s "https://$HOST/tee/info" -o info.json
NONCE=$(openssl rand -hex 32)
curl -s "https://$HOST/tee/attestation?nonce=$NONCE" -o att.json

TLS_FP=$(openssl s_client -connect "$HOST:443" -servername "$HOST" </dev/null 2>/dev/null \
  | openssl x509 -pubkey -noout \
  | openssl pkey -pubin -outform der \
  | openssl dgst -sha256 -r | cut -d' ' -f1)

SIGNING_ADDRESS=$(jq -r .signing_address att.json)
EXPECTED="$(printf %s "$SIGNING_ADDRESS$TLS_FP" | xxd -r -p | openssl dgst -sha256 -r | cut -d' ' -f1)$NONCE"
[ "$EXPECTED" = "$(jq -r .report_data att.json)" ] && echo "report_data OK"

key() { jq -r ".$1" att.json | cut -d+ -f3- | base64 -d | tail -c 32 | xxd -p -c 64; }
[ "$(key log_key)$(key notary_key)" = "$SIGNING_ADDRESS" ] && echo "notary keys OK"

docker run -d --rm --name dstack-verifier -p 127.0.0.1:8090:8080 \
  -e DSTACK_VERIFIER_ATTESTATION__URLS__PCCS=https://api.trustedservices.intel.com \
  dstacktee/dstack-verifier@sha256:0ed61d60f6e0d44cf466e15dc6894f37152d8567cfa76bd8785a921b2d906c38
jq '{attestation}' att.json \
  | curl -s -X POST http://127.0.0.1:8090/verify -H 'content-type: application/json' -d @- -o verdict.json

[ "$(jq -r .details.app_info.compose_hash verdict.json)" = "$(jq -r .compose_hash info.json)" ] \
  && [ "$(jq -j .app_compose info.json | openssl dgst -sha256 -r | cut -d' ' -f1)" = "$(jq -r .compose_hash info.json)" ] \
  && echo "compose OK"
jq -r .app_compose info.json | jq '{key_provider, key_provider_id, gateway_enabled}'
```

Checks: `request_nonce` equals `$NONCE`; `tls_cert_fingerprint` equals your `TLS_FP` (cert renews about every 60 days); `report_data` = `SHA-256(signing_address ‖ tls_fingerprint)` + nonce; `signing_address` = log key + notary key. Verifier must report `is_valid: true`, `details.report_data` equal, `details.os_image_is_dev` `false` (on Google Cloud `null`, then `details.app_info.os_image_hash` must equal `os_image_hash` and be KMS-allowed), `details.tcb_status` `UpToDate`, `details.advisory_ids` `[]`, stable `details.app_info.app_id`. `key_provider` must be `kms`, `gateway_enabled` `false`; note `key_provider_id`.

## Transparency proofs

Every execution's audit events go into an append-only Merkle log whose checkpoints are signed by a notary in the TEE and reported to an independent witness on `front-1`.

Pin these yourself, never read them from an API response:

|                                   |                                                                    |
| --------------------------------- | ------------------------------------------------------------------ |
| Log origin                        | `api.agentsonintents.com/log`                                      |
| Witness public key (hex, Ed25519) | `598165a18b588f504e159c0e2573d73983ae22bf15cf80d36902276d63a11101` |

The witness key is also `WITNESS_PUBLIC_KEY` in the attested `app_compose`. Log tiles and latest checkpoint: `https://log.agentsonintents.com/`.

`GET /v1/agents/{agent_id}/operations/{correlation_id}/proof?from_size=<size>` (API key; `op_…` only, owner intents have no proof).

```typescript
import {
  createAgentApi,
  fetchWitnessCheckpoint,
  NoteError,
  ProofError,
  verifyOperationProof,
} from "@near-intents-agent-api/sdk";

const ORIGIN = "api.agentsonintents.com/log";
const WITNESS_PUBLIC_KEY = "598165a18b588f504e159c0e2573d73983ae22bf15cf80d36902276d63a11101";
const api = createAgentApi({ apiKey: process.env.NEAR_INTENTS_AGENT_API_KEY! });

try {
  const head = await fetchWitnessCheckpoint(
    "https://api.agentsonintents.com",
    ORIGIN,
    WITNESS_PUBLIC_KEY,
  );
  const proof = await api.getOperationProof(agentId, correlationId, {
    from_size: String(head.size),
  });
  const verified = verifyOperationProof(proof, ORIGIN, head);
  for (const event of verified.proven)
    console.log(event.fields.action, event.fields.createdAt, event.evidence);
  console.log(verified.pending, verified.unlogged, verified.birthReportData);
} catch (error) {
  if (error instanceof NoteError || error instanceof ProofError)
    throw new Error("proof does not hold");
  throw error;
}
```

Response:

| Field            | Description                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `correlation_id` | The execution                                                                                                                         |
| `origin`         | `api.agentsonintents.com/log` on the hosted API                                                                                       |
| `notary`         | `log_key`, `notary_key`, `signing_address`, `birth` (`attestation`, `report_data`, `previous`), or `null` before the first checkpoint |
| `events[]`       | Retained audit events, oldest first: `action`, `created_at`, `status`, `proof`, `evidence`                                            |

| Event `status` | Meaning                                  | `proof`                       |
| -------------- | ---------------------------------------- | ----------------------------- |
| `PROVEN`       | In a published checkpoint                | `c2sp.org/tlog-proof@v1` text |
| `PENDING`      | Next checkpoint will cover it; ask later | `null`                        |
| `UNLOGGED`     | Recorded before the log started          | `null`                        |

`verifyOperationProof` (offline, SDK 0.8.0+ requires `trusted`) checks: notary keys match the pinned origin and birth `report_data`; checkpoint signed by the log key and cosigned by the notary key; checkpoint extends your trusted one; opening hashes to an included leaf naming this execution, action and time; `evidence` hashes to `evidenceHash`. Then you: check settlement transactions on-chain (`tx_hash`, `transaction_hash`, `settlement_tx_hash`, and `destination_tx_hash` only when the withdrawal `chain` is `near`), and verify `notary.birth` with a quote verifier; its `report_data` must equal `verified.birthReportData`. Store the returned checkpoint as your next trusted head only after that. Example: https://github.com/NEAR-Intents-Agent-API/examples/tree/main/11-verify-operations

Retention: 90 days of audit events. Errors: `operation_not_found` (404), `transparency_log_disabled` (501), `transparency_checkpoint_behind` (409, fetch a fresh head and retry).

## Receipts

When a `transfer`, `withdraw`, `swap`, `limit_order` or `deposit` settles (`SUCCESS`), the API writes a separate log leaf (action `execute.receipt`) committing only to the settled terms. It names no agent, account or key, so it can be handed to a payee who verifies it without an API key. Not for shield, unshield, native NEAR, or EVM and Solana signing. SDK 0.9.0+: `getReceipt`, `listReceipts`, `verifyReceipt`, `verifyPaymentReceipt`, `logTileReader`.

Label fields (both part of the idempotency hash):

| Field       | On                                                       | Seen by               | Description                                                                                                         |
| ----------- | -------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `reference` | `transfer`, `withdraw`                                   | Payee, in the receipt | 1-128 printable ASCII without spaces (e.g. order id or `sha256:<hex>`). Not checked for uniqueness. Never on chain. |
| `note`      | `transfer`, `withdraw`, `swap`, `limit_order`, `deposit` | Account only          | 1-500 characters on one line. Never sent to the provider or on chain; never in a receipt.                           |

Endpoints (API key):

- `GET /v1/agents/{agent_id}/operations/{correlation_id}/receipt` (`api.getReceipt(agentId, correlationId)`)
- `GET /v1/agents/{agent_id}/receipts?type=&limit=&cursor=` (`api.listReceipts(agentId, { type?, limit?, cursor? })`): newest first; `type` one of `transfer`, `withdraw`, `swap`, `limit_order`, `deposit`; `limit` 1-100 (default 25). With `type` a page may hold fewer items while `next_cursor` is set; page until `null`.

| Item field       | Description                                                                                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `correlation_id` | `op_…`                                                                                                                                                                                        |
| `type`           | Decides `details` fields                                                                                                                                                                      |
| `status`         | `PROVEN`, `PENDING` (read again later), `UNLOGGED` (never gets a receipt)                                                                                                                     |
| `details`        | Terms plus account-only `settled_at`, `usd_value` (six decimals, rounded up, dispatch-time valuation), `note`, `grant_id`, `policy_epoch`; deposits also `deposit_address`, `deposit_tx_hash` |
| `receipt`        | `{ version: 1, origin, leaf_index, opening, terms }` to hand over; `null` unless `PROVEN`                                                                                                     |

Committed terms per type:

| `type`        | Fields                                                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `transfer`    | `asset`, `amount`, `recipient`, `confidential`, `reference?`                                                                       |
| `withdraw`    | as transfer plus `chain`, `memo?`, `amount_out?`                                                                                   |
| `swap`        | `origin_asset`, `destination_asset`, `amount`, `min_amount_out?`, `confidential`, `amount_out?`                                    |
| `limit_order` | `origin_asset`, `destination_asset`, `amount`, `side`, `price`, `quantity`, `deadline?`, `confidential`, `order_id`, `amount_out?` |
| `deposit`     | `origin_asset`, `destination_asset?`, `amount?`, `confidential`, `deposited_amount?`, `amount_out?`                                |

Plus settlement identifiers the provider reported (`intent_hash`, `transfer_intent_hash`, `tx_hash`, `destination_tx_hash`, `settlement_tx_hash`, `receipt_hash`); at least one, or a limit order's `order_id`. Omitted from receipts: tenant, agent id, NEAR account, wallet id, key id, grant, policy epoch, request hash, provider request ids, fees, `usd_value`, `note`, and for deposits the deposit address and paying transaction.

What it proves: the log records the execution as settled with these terms at that time. Not who paid; the same receipt can be shown twice, so accept each `correlationId` once. Withdrawal `amount` is the debit (fees come out of it); `amount_out` is the reported delivery. Limit order: funded and placed, not filled. Deposit: funds credited, not sender. Confidential transfer: settled on provider report with an intent hash.

Errors: `receipt_not_available` (409; not settled, failed, other type, or no longer retained), `transparency_log_disabled` (501). Receipts last as long as the audit log keeps events (90 days); a receipt you hold keeps verifying.

### Verify a receipt (no API key)

```typescript
import {
  fetchWitnessCheckpoint,
  LogUnavailableError,
  logTileReader,
  NoteError,
  ProofError,
  ReceiptNotCoveredError,
  verifyPaymentReceipt,
} from "@near-intents-agent-api/sdk";

const ORIGIN = "api.agentsonintents.com/log";
const WITNESS_PUBLIC_KEY = "598165a18b588f504e159c0e2573d73983ae22bf15cf80d36902276d63a11101";

const trusted = await fetchWitnessCheckpoint(
  "https://api.agentsonintents.com",
  ORIGIN,
  WITNESS_PUBLIC_KEY,
);
const readTile = logTileReader("https://log.agentsonintents.com/");

try {
  const payment = await verifyPaymentReceipt(receipt, {
    origin: ORIGIN,
    trusted,
    readTile,
    expect: {
      recipient: "shop.near",
      asset: "nep141:usdc.near",
      amount: "2500000",
      reference: "order-42",
    },
  });
  await markAccepted(payment.correlationId);
} catch (error) {
  if (error instanceof ReceiptNotCoveredError || error instanceof LogUnavailableError) {
    await retryLater();
  } else if (error instanceof NoteError || error instanceof ProofError) {
    await reject();
  } else throw error;
}
```

- `verifyReceipt(receipt, { origin, trusted, readTile })`: any receipt; returns typed `terms`, `correlationId`, `settledAt`, `leafIndex`.
- `verifyPaymentReceipt(..., expect)`: only a transfer or withdrawal matching `expect`. `recipient`, `asset`, `amount`, `reference` required, exact (missing one throws `TypeError`). `confidential` omitted accepts confidential only; public withdrawals need `confidential: false`. `chain` required to match a withdrawal (without it only transfers match). `memo` exact; without it a withdrawal with a memo never matches; `""` matches only an explicit empty memo. Returns `correlationId`, `type`, `settledAt`, terms, `chain`, `memo`, `amountOut`, settlement hashes, `leafIndex`.
- Errors: `ReceiptNotCoveredError` (fetch a newer head), `LogUnavailableError` (retry later), `NoteError`/`ProofError` (reject).
- For many receipts, fetch the witness head once and reuse one tile reader.
