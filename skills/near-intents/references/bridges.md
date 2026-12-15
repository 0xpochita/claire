# Bridges

Source: https://docs.near-intents.org/integration/bridging/overview.md, https://docs.near-intents.org/integration/bridging/btc-deposit-refund.md, https://docs.near-intents.org/learn/omni-bridge/overview.md, https://docs.near-intents.org/learn/omni-bridge/how-it-works.md, https://docs.near-intents.org/security-compliance/terms-of-service.md (Section 7.7)

Bridges move assets between the Verifier contract `intents.near` and external chains. On withdrawal the protocol selects the bridge from the destination chain. 1Click chooses the route per asset, not by chain list alone.

## Routes

| Bridge              | 1Click route ID | Chains                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Operator / docs                                             |
| ------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Omni Bridge route   | `omni_bridge`   | Solana, Polygon, BNB, Avalanche, Fogo, Aptos, Starknet, Zcash, HyperEVM, HyperCore (the SDK chain map)                                                                                                                                                                                                                                                                                                                                                 | https://docs.near.org/chain-abstraction/omnibridge/overview |
| Bridge (PoA Bridge) | `poa_bridge`    | Widest set. Bridge manager accepts: Ethereum, Base, Arbitrum, Robinhood Chain, Gnosis, BNB, Berachain, Polygon, Optimism, Avalanche, XLayer, Monad, ADI, Plasma, Scroll, Bitcoin, Dash, Dogecoin, Zcash, Litecoin, Bitcoin Cash, PRL, NEAR, Solana, Fogo, TON, Tron, XRP, Aptos, Movement, Sui, Stellar, Cardano, Starknet, Aleo, HyperCore, QTC, Miden. HyperEVM is in the config for HyperCore deposits only, not a general deposit/withdraw network | Developed and operated by Intents Technology (ToS)          |
| HOT Bridge          | `hot_bridge`    | Polygon, BNB, TON, Optimism, Avalanche, Stellar, Monad, XLayer (chain id `xlayer`), ADI, Scroll, Plasma                                                                                                                                                                                                                                                                                                                                                | https://docs.hotdao.ai/omni-tokens                          |

A chain on the Bridge list can also be quoted on the HOT or Omni route.

Doc ambiguity: the bridging overview says Near One runs a separate Omni Bridge for Bitcoin, Ethereum, Solana and a few other chains, and that "that bridge is not this route" (`omni_bridge`). The Omni Bridge learn page says Intents uses Near One's Omni Bridge for Ethereum, Base, Arbitrum, BNB, Solana and Bitcoin, and that it is "not HOT Bridge and not the Bridge". Treasury docs say BTC and ZEC withdrawals are built by Omni Bridge. Do not assume which bridge a given asset uses; it is per asset.

## Omni Bridge (Near One) trust model

Two actors:

- Relayer: carries messages/proofs and broadcasts signed transactions. Cannot mint, steal or rewrite a transfer. Replaceable; anyone can do the job.
- MPC Network node operators (NEAR Chain Signatures): jointly hold the bridge key as threshold MPC fragments. Already running. Sign only when assets leave NEAR.

| Direction | Mechanism                                                                                                                              | You trust                  |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Onto NEAR | Proof from source chain. Bitcoin and Ethereum: light client on NEAR. Solana and several EVM L2s: Wormhole. Anyone can submit the proof | Nobody (proof is checked)  |
| Off NEAR  | MPC operators jointly sign a payment on the destination chain, relayer broadcasts                                                      | MPC Network node operators |

Requesting a deposit address does not contact operators and signs nothing; the address is calculated from a public key.

## Bitcoin custody model

- You send BTC, receive nBTC (Bitcoin on NEAR, 1:1); returning nBTC gets BTC back.
- Deposit address = derived from your NEAR account + any arrival instructions (hashed) combined with the bridge master public key. Deterministic: same request, same address; anyone can recompute it.
- Deposit: relayer submits a Merkle proof of your Bitcoin transaction; the BTC light client on NEAR checks it; nBTC is minted. Operators do not sign.
- No vault: deposits are not swept. A withdrawal spends several deposit addresses directly, each with its own MPC signature, plus change.
- Change goes to one bridge-controlled change address (derived from the bridge's own account name) and is reused for later withdrawals. BTC change address: `bc1qp42j7hn3lup7gck6y6eks6x2lmnp800t6gy7sk`. ZEC change address: `t1KfwsnwJeNRVjQGBDZhwKskpQbih2qx5Ua`.
- Benefits listed: no honeypot, no extra sweep hop/fee, nothing to drain with one approval, auditable.
- If all operators go offline, withdrawals stop; deposits cannot be stopped that way.
- Omni's UTXO connector uses the same model for other UTXO chains it supports.

## Refund a stuck BTC deposit

Use only when all are true: you sent BTC to a bridge deposit address, the deposit never completed on NEAR (no nBTC received), and you want BTC back to a Bitcoin address you control.

Contract: `satoshi-bridge` (https://github.com/Near-One/btc-bridge), mainnet `btc-connector.bridge.near`. Refund is rejected if the deposit was already finalized via `verify_deposit` or `safe_verify_deposit`. There is no "is finalized" view; a successful `request_refund` confirms it never completed.

Prerequisites:

- `bridge-cli` from https://github.com/Near-One/bridge-sdk-rs/releases/latest, or build: `git clone https://github.com/near-one/bridge-sdk-rs.git && cd bridge-sdk-rs && cargo build --release` (binary `./target/release/bridge-cli`).
- `near-cli` (https://github.com/near/near-cli-rs).
- BTC deposit tx hash and the `vout` of the deposit address.
- Funded NEAR account. Signer for `bridge-cli` via env vars or `.env`:

```bash
NEAR_SIGNER=<signer-account-id>
NEAR_PRIVATE_KEY=<signer-private-key>
```

### Step 1: request refund (`bridge-cli`)

```bash
bridge-cli mainnet btc-request-refund \
    --chain btc \
    --btc-tx-hash <btc-tx-hash>
```

The CLI asks the bridge indexer which output is a tracked deposit address, recovers the original `DepositMsg` and uses its `refund_address`.

| Argument                                                          | Use                                                                                                                                                                 |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--vout N`                                                        | Pick an output when the tx has more than one tracked deposit address                                                                                                |
| `--refund-address X`                                              | Only used when the original `DepositMsg` has no `refund_address`; otherwise ignored                                                                                 |
| `--recipient-id`, `--fee`, `--msg`, `--no-deposit-refund-address` | Supply original deposit args manually instead of indexer lookup. Must match deposit-time values; the contract recomputes the deposit address and rejects mismatches |
| `--dry-run`                                                       | Print unsigned `request_refund` NEAR tx (base64 borsh) for offline signing. Requires `--near-public-key`                                                            |

Manual args example (the `safe_deposit.msg` path):

```bash
bridge-cli mainnet btc-request-refund \
    --chain btc \
    --btc-tx-hash <btc-tx-hash> \
    --recipient-id intents.near \
    --refund-address bc1q.... \
    --msg '{"receiver_id":"your_account.near"}'
```

### Step 2: wait for timelock, then `execute_refund` (`near-cli`, callable by anyone)

| Timelock | Condition                                             |
| -------- | ----------------------------------------------------- |
| 2 days   | `refund_address` was provided in the original deposit |
| 14 days  | `refund_address` was not provided                     |
| Instant  | Caller holds the DAO or `RefundOperator` role         |

`utxo_storage_key` is `<btc_tx_hash>@<vout>`. Attach the storage deposit returned by `required_balance_for_execute_refund` (1 NEAR on mainnet at time of writing). It is not returned; treat it as a fee.

```bash
near contract call-function as-read-only btc-connector.bridge.near \
    required_balance_for_execute_refund json-args '{}' \
    network-config mainnet now
```

```bash
near contract call-function as-transaction btc-connector.bridge.near \
    execute_refund \
    json-args '{"utxo_storage_key":"<btc-tx-hash>@0"}' \
    prepaid-gas '100.0 Tgas' \
    attached-deposit '1 NEAR' \
    sign-as your-account.near \
    network-config mainnet sign-with-keychain send
```

### Step 3: trigger MPC signing (`bridge-cli`)

`execute_refund` creates a `BTCPendingInfo` and emits `GenerateBtcPendingInfo`. Take `btc_pending_id` from the event logs (explorer or `near tx-status`):

```bash
bridge-cli mainnet near-sign-btc-transaction \
    --chain btc \
    --btc-pending-id <btc_pending_id from execute_refund logs>
```

The relayer then broadcasts the Bitcoin transaction. If you attach a sufficient fee, the relayer has a good chance of handling it from step 2.

Notes: if `DepositMsg.refund_address` was set, the contract enforces payout to exactly that address.

## Bridging risk (ToS 7.7)

While in progress, assets may be held or locked in bridge infrastructure. Risks include delays, failed/partial/stuck transfers, exploits, relayer or validator failure, reorgs, and permanent loss when sending to a wrong/unsupported address or network or with a missing/incorrect memo, tag or metadata. Intents Technology has no obligation to reverse, retry, refund or recover. Bridging is subject to screening and may be delayed, blocked, frozen or rejected.
