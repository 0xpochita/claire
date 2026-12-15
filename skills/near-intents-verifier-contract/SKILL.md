---
name: near-intents-verifier-contract
description: Direct integration with the NEAR Intents Verifier smart contract (intents.near, formerly "Defuse"). Covers account abstraction and add_public_key, deposits via ft_transfer_call, wNEAR wrapping, token IDs (nep141:, nep171:, nep245:), mt_balance_of, intent payloads (transfer, token_diff, ft_withdraw, storage_deposit), nonces and current_salt, signing standards (nep413, erc191, tip191, raw_ed25519, webauthn, ton_connect, sep53), execute_intents, simulate_intents, withdrawals and refunds, and DIP-4 events. Use when building on intents.near without the 1Click API.
---

# NEAR Intents Verifier Contract

The Verifier (`intents.near`) is the on-chain settlement layer of NEAR Intents. Deposited tokens are credited to accounts in the contract's internal ledger (NEP-245 multi-token balances). Signed intents move those balances (transfers, swaps); tokens leave the contract only on withdrawal. Control stays with the keys that can sign for each account.

Most swap integrations do not need this layer: use `near-intents-1click-api`. Use this skill for lower-level control: calling the contract directly, or building payloads for the Message Bus (see `near-intents-market-makers`). Overview of the whole protocol: `near-intents`.

## Key facts

| Item             | Value                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| Contract         | `intents.near` (mainnet only, no testnet deployment; test with small amounts)                          |
| Source           | https://github.com/near/intents (Rust docs: https://near.github.io/intents/)                           |
| RPC used in docs | `https://rpc.fastnear.com`                                                                             |
| SDK used in docs | `near-api-js` (`Account`, `JsonRpcProvider`, `account.callFunction`, `provider.callFunction`)          |
| Write calls      | `execute_intents`, `add_public_key`, `remove_public_key`, `ft_withdraw`, `nft_withdraw`, `mt_withdraw` |
| View calls       | `mt_balance_of`, `mt_batch_balance_of`, `current_salt`, `simulate_intents`                             |
| Native NEAR      | Not accepted. Wrap to wNEAR (`wrap.near`, token id `nep141:wrap.near`) first                           |

## Mental model

1. **Account.** Every user is a NEAR `AccountId` inside the Verifier: a named account (`alice.near`, must register a key with `add_public_key`) or an implicit account derived from the signing key (EdDSA -> 64-char hex, ECDSA -> `0x...` Ethereum-style address; key is registered automatically). See `references/account-abstraction.md`.
2. **Deposit.** Call `ft_transfer_call` on the token contract with `receiver_id: "intents.near"`. The `msg` decides who is credited and can carry intents to run immediately.
3. **Intent.** A JSON action (`transfer`, `token_diff`, `ft_withdraw`, ...). The signer of the payload is the account acted upon.
4. **Payload.** `signer_id`, `verifying_contract`, `deadline`, `nonce`, `intents[]`, signed with one of the supported standards into a `MultiPayload`.
5. **Execute.** `execute_intents({ signed: [MultiPayload, ...] })`. Intents in the list execute in order; a batch of `token_diff` must net to zero per token. Anyone holding the signed payloads can submit them (Message Bus, a solver, yourself).
6. **Withdraw.** `ft_withdraw` as a direct call or as an intent. Leaving `msg` unset keeps refund protection.

## Token IDs

| Standard            | Prefix    | Example                          |
| ------------------- | --------- | -------------------------------- |
| NEP-141 fungible    | `nep141:` | `nep141:wrap.near`               |
| NEP-171 NFT         | `nep171:` | `nep171:coolnfts.near:rock.near` |
| NEP-245 multi token | `nep245:` | `nep245:mygame.near:shield.near` |

Prefixed IDs are used in `transfer` and `token_diff` intents and in `mt_balance_of`. Withdraw intents (`ft_withdraw`, `nft_withdraw`, `mt_withdraw`) and direct withdraw calls take the unprefixed contract (`usdc.near`). Amounts are strings in the token's smallest unit (wNEAR 24 decimals, USDC 6).

## End-to-end example (near-api-js)

Deposit USDC, transfer some to another account via a signed NEP-413 intent, simulate, execute, check balance, withdraw. The NEP-413 signing function is left to your wallet or key library: the Verifier docs define the signed shape (`public_key`, `signature` as `ed25519:<base58>`) but not the NEP-413 hashing; follow https://github.com/near/NEPs/blob/master/neps/nep-0413.md.

```typescript
import { Account, JsonRpcProvider, teraToGas, KeyPairString } from "near-api-js";
import { randomBytes } from "crypto";

const VERIFIER = "intents.near";
const accountId = "alice.near";
const privateKey = "ed25519:3D4YudU..." as KeyPairString;

const provider = new JsonRpcProvider({ url: "https://rpc.fastnear.com" });
const account = new Account(accountId, provider, privateKey);

declare function signNep413(args: {
  message: string;
  nonce: Buffer;
  recipient: string;
}): Promise<{ public_key: string; signature: string }>;

await account.callFunction({
  contractId: VERIFIER,
  methodName: "add_public_key",
  args: { public_key: "ed25519:<base58>" },
  gas: teraToGas("100"),
  deposit: 1n,
});

await account.callFunction({
  contractId: "usdc.near",
  methodName: "ft_transfer_call",
  args: { receiver_id: VERIFIER, amount: "1000000", msg: "" },
  gas: teraToGas("100"),
  deposit: 1n,
});

const salt: string = await provider.callFunction({
  contractId: VERIFIER,
  method: "current_salt",
  args: {},
});
const nonce = Buffer.concat([Buffer.from(salt, "hex"), randomBytes(28)]);

const message = JSON.stringify({
  signer_id: accountId,
  deadline: new Date(Date.now() + 5 * 60_000).toISOString(),
  intents: [{ intent: "transfer", receiver_id: "bob.near", tokens: { "nep141:usdc.near": "10" } }],
});

const { public_key, signature } = await signNep413({ message, nonce, recipient: VERIFIER });

const signed = [
  {
    standard: "nep413",
    payload: { recipient: VERIFIER, nonce: nonce.toString("base64"), message },
    public_key,
    signature,
  },
];

const sim = await provider.callFunction({
  contractId: VERIFIER,
  method: "simulate_intents",
  args: { signed },
});
console.log(sim);

await account.callFunction({
  contractId: VERIFIER,
  methodName: "execute_intents",
  args: { signed },
  gas: teraToGas("300"),
});

const balance = await provider.callFunction({
  contractId: VERIFIER,
  method: "mt_balance_of",
  args: { account_id: accountId, token_id: "nep141:usdc.near" },
});

await account.callFunction({
  contractId: VERIFIER,
  methodName: "ft_withdraw",
  args: { token: "usdc.near", receiver_id: accountId, amount: "500000" },
  gas: teraToGas("100"),
  deposit: 1n,
});
```

Notes on the example:

- `add_public_key` is only needed once per key for named accounts; skip for implicit accounts.
- For NEP-413, `verifying_contract` and `nonce` are not inside `message`: the contract comes from `payload.recipient`, the nonce from `payload.nonce`. Other standards (`erc191`, `raw_ed25519`, `sep53`, `webauthn`, `ton_connect`) put the full payload (`signer_id`, `verifying_contract`, `deadline`, `nonce`, `intents`) in the signed string. See `references/signing-intents.md`.
- The docs do not state gas or attached deposit for `execute_intents`; `300` Tgas above is the NEAR per-transaction maximum, not a documented requirement. Calling `simulate_intents` via a view call is inferred from it not modifying state.
- Nonce layout: see the nonce gotcha below; validate with `simulate_intents` before executing.

## Simulation

`simulate_intents` takes the same `{ signed: [...] }` input and returns `intents_executed[]` (`intent_hash`, `account_id`, `nonce`), `logs` (DIP-4 `EVENT_JSON:` strings), `min_deadline`, and `state` (`fee` in pips, 100 pips = 0.01%; `current_salt` hex). It only reflects side effects inside the Verifier, not external async calls (e.g. the token contract on withdrawal). See `references/simulating-intents.md`.

## Events

NEP-297 logs prefixed `EVENT_JSON:` with `{ "standard": "dip4", "version": "0.3.0", "event", "data": [] }`. Intent events: `public_key_added`, `public_key_removed`, `transfer`, `token_diff`, `intents_executed`, `ft_withdraw`, `nft_withdraw`, `mt_withdraw`, `native_withdraw`, `storage_deposit`. Balance events (NEP-245): `mt_mint` (deposit), `mt_burn` (withdrawal), `mt_transfer` (moves between accounts). Withdrawal events are emitted when the intent is made, not on confirmed success. See `references/events.md`.

## Gotchas

- **Nonce.** 256-bit, base64, never reused per account. Docs state the layout `[4-byte salt][28-byte unique data]`, with the salt from `current_salt` or `simulate_intents` (`state.current_salt`, e.g. `"252812b3"`); the salt rotates, so fetch it before building intents. Doc gap: every recent example nonce in the docs decodes to `5628f6c6 00 252812b3 ...` (salt at byte offset 5, after a 5-byte prefix), matching the "versioned nonces" in https://github.com/near/intents/tree/main/defuse#nonces rather than the stated layout. Check that page and confirm with `simulate_intents` before relying on a layout.
- **Deadline.** ISO 8601 string (e.g. `2025-05-21T12:23:04.252814Z`). `min_deadline` in the simulation response is the earliest across the batch.
- **Ordering is not completion order.** Intents execute in list order, but cross-contract calls they trigger (storage deposit, withdrawals) may finish in any order. Do not rely on `storage_deposit` landing before a withdrawal in the same batch.
- **token_diff must balance.** Across one `execute_intents` batch, diffs must sum to zero per token or the whole batch fails.
- **Storage deposits.** Receivers on NEP-141 contracts need NEP-145 storage. Pay it with the `storage_deposit` intent or the `storage_deposit` field on `ft_withdraw`; the wNEAR amount comes from the signer's `nep141:wrap.near` balance and is never refunded, even on failure.
- **wNEAR only.** Never send native NEAR to `intents.near`. Wrap with `wrap.near` `near_deposit`, then `ft_transfer_call`. `native_withdraw` exists for taking NEAR out.
- **msg is always a string.** In `ft_transfer_call`, a `DepositMessage` object must be JSON-encoded into the `msg` string.
- **Refunds.** A withdrawal with `msg` omitted or `null` uses `ft_transfer` and is refunded on failure. Any string, including `""`, switches to `ft_transfer_call` with no refund.
- **1 yoctoNEAR.** `ft_transfer_call`, `ft_withdraw` and `add_public_key` calls attach `1` yoctoNEAR; docs use 100 Tgas.
- **ECDSA keys.** Public keys must be uncompressed 64 bytes; signatures raw (not DER). Secp256k1 signatures are 65 bytes with `v` normalized to `0` or `1`.
- **Key rotation.** When a full access key is removed from a NEAR account, also call `remove_public_key` on `intents.near`. For implicit accounts, a leaked key must be rotated manually in the Verifier.

## References

| File                                   | Read when                                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `references/account-abstraction.md`    | Named vs implicit accounts, `add_public_key` / `remove_public_key`, frontend auth flow, key rotation          |
| `references/deposits.md`               | Depositing NEP-141/171/245 tokens, the `msg` parameter and `DepositMessage`, listing deposited NEP-141 tokens |
| `references/near-token.md`             | Wrapping native NEAR into wNEAR and depositing it                                                             |
| `references/balances-and-token-ids.md` | Token ID prefixes, `mt_balance_of`, `mt_batch_balance_of`                                                     |
| `references/intent-types.md`           | JSON shape of every intent, payload fields, nonce and salt, ordering and atomicity                            |
| `references/signing-intents.md`        | `MultiPayload` shape for each signing standard, key and signature encodings                                   |
| `references/withdrawals.md`            | `ft_withdraw` / `nft_withdraw` / `mt_withdraw` / `native_withdraw`, refund rules                              |
| `references/simulating-intents.md`     | `simulate_intents` input/output, fees, salt, accuracy limits                                                  |
| `references/events.md`                 | DIP-4 event format, intent and multi-token event names for indexers                                           |

Related skills: `near-intents` (overview), `near-intents-1click-api` (managed swaps), `near-intents-market-makers` (Message Bus, solvers), `near-intents-agent-api`, `near-intents-devkit`.
