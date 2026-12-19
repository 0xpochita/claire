# Routes

Every route implements `unsupportedReason`, `quote` and `execute` (an async generator of steps that returns `{ txHash, simulated?, checks? }`). All quotes expire after 60 s.

## Privacy Pools (`privacy-pools`)

- SDK: `@0xbow/privacy-pools-v2-sdk`. Mainnet deployment on BNB Chain (56): pool `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`, entrypoint `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`, RelaySwaps `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8`.
- Kinds: `shield`, `send`, `unshield`, `swap`, `yield`. Pool token BNB; yield token USDT into the ppUSDT vault (`0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2`) on Aave v3 aBnbUSDT, vault fee 20% of yield.
- Minimum deposit 0.02 BNB, 10 USDT.
- Shield: registers the private account on first use (two transactions), then one Entrypoint deposit. ETA 10 to 60 min (ASP approval). Fee 0.
- Send: private transfer inside the pool when the recipient has a registered account, else a relayed private withdrawal to their address. Unshield: relayed withdrawal. Fee: relayer quote, paid in the moved asset. ETA 30 to 120 s.
- Swap: `prepareSwapQuote` then `relayWithdrawAndSwap` through RelaySwaps with a LiFi route, slippage 0.5%, fee = LiFi fee and gas costs. ETA 30 to 120 s.
- Input selection: at most 5 notes from at most 2 deposit labels, else `Not enough approved private balance`.
- Steps: `sign` Register your private account (2 transactions); `prove` Preparing private deposit / Generating zero-knowledge proof / Finding approved private notes; `approve` Approve the vault to use your tokens; `relay` Relaying private transfer inside the pool / Proving and relaying private swap; `confirm` Confirm the deposit in your wallet.
- Simulation: balance, deposit proof with throwaway key, approve plus deposit with `eth_simulateV1`, relayer fee, swap route. Skips registration, spend proofs and relays.
- Caveats: needs an archive RPC with `eth_getLogs`; circuit artifacts come from `endpoints.ipfs`; the SDK's RPC, relayer, ASP and IPFS calls do not use the router `fetch`.

## Hinkal (`hinkal`)

- SDK: `@hinkal/common`. Mainnet only, BNB Chain only. Tokens USDT, USDC, BNB.
- Kinds: `shield` (approve and deposit), `send` (to a 0x address: deposit and scheduled relayed withdrawal, polled every 5 s for up to 15 min; to a Hinkal recipient: private transfer), `unshield` (withdraw to recipient or `account`), `swap` (LiFi via Hinkal).
- Fees: shield 0, send and unshield 0.25%, swap 0.35% taken from the output. ETA: shield, send, unshield 30 to 90 s; swap 60 to 180 s. Quote timeout 20 s.
- Steps: `sign` Sign in to Hinkal; `approve` Approve and shield / Approve and deposit; `prove` Generating proof; `relay` Relaying private send; `confirm` Confirming.
- Simulation: balance and approval to Hinkal, fresh swap price. Skips the deposit call (needs SDK calldata), proofs and relayer transfers.

## NEAR Intents (`near`)

- 1Click API. Mainnet only, BNB Chain only, tokens BNB, USDT, USDC. Kinds `send`, `swap`.
- Needs `account` as the refund address, else `Connect a wallet`. Recipient must be a BNB Chain address; swaps default to `account`.
- Quote: `EXACT_INPUT`, slippage 100 bps, deposit and refund on origin chain, 10 min deadline. Fee = `amountInUsd - amountOutUsd`. ETA from `timeEstimate` to 3x.
- Confidential: first asks with `confidentiality: "basic"`; on 401 or 403 it falls back to a public quote and skips confidential requests for 10 min (per router). Needs `ONE_CLICK_JWT` on the proxy and a 1Click user session.
- Steps: `sign` Locking NEAR Intents quote; `approve` Confirm <token> deposit in wallet; `confirm` Confirming deposit on BNB Chain; `relay` Settling on NEAR private shard / Settling on NEAR Intents. Status polled every 3 s for up to 30 min.
- Simulation: dry quote, balance, simulated transfer to your own account in place of the deposit address; reports whether confidential settlement is available.

## AnomaPay (`anomapay`)

- SDK: `@anomaorg/anoma-app-sdk`. BNB Chain on mainnet. Tokens USDC, USDT. Kinds `shield`, `send`, `unshield`, `swap` (USDC and USDT only).
- Needs `anomaPay.backendUrl` (else `Backend access pending`); non-shield kinds also need `indexerUrl` (else `Indexer access pending`). Credentials are issued by Heliax.
- Shield: Permit2 approval if needed and a Permit2 deposit signature. Send to an AnomaPay Pay Address is a private transfer; send to a 0x address is a private withdrawal.
- Fee: shield 0, otherwise about 0.2%; execution refuses when the fee exceeds 10% of the amount. ETA 60 to 180 s. Backend polled every 5 s for up to 10 min.
- Steps: `sign` Unlocking your AnomaPay keys / Signing the Permit2 deposit; `approve` Switching wallet / Checking allowance for Permit2; `prove` Proving on the AnomaPay backend; `relay` Relaying; `confirm` Confirming.
- Trust: the backend builds the proof and sees the payment details.

## Zama (`zama`)

- SDK: `@zama-fhe/sdk`. Quotes for chain `bnb` with USDC, executes on the BNB Chain testnet (97) cUSDC deployment; the wallet is switched there.
- Kinds `shield` (approve and wrap USDC into cUSDC), `send` (decrypt permit, encrypt amount, confidential transfer to a 0x address), `unshield` (unwrap request, decryption, finalize). Swaps and yield are unsupported.
- cUSDC has 6 decimals; amounts that round to zero are rejected. Fee 0. ETA shield and send 15 to 40 s, unshield 30 to 90 s.
- Simulation: balance plus approve and wrap for shield; for send and unshield it can only confirm that a confidential balance exists.
