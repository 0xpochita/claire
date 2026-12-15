---
name: near-intents
description: Entry point for NEAR Intents, the intent-based cross-chain swap and settlement protocol (Verifier contract intents.near, solvers/market makers, Message Bus, 1Click Swap API, Agent API, Confidential Intents, Omni/HOT/PoA bridges). Use when a task mentions NEAR Intents, intents.near, 1click.chaindefuser.com, chaindefuser, defuse, nep141/nep245 asset IDs, supported chains, fees, swap limits, SHIELD incidents, treasury addresses, BTC deposit refunds or "which NEAR Intents integration should I use", then route to the matching sibling skill.
---

# NEAR Intents

Router skill. Explains the protocol, picks the integration path, and holds the cross-cutting facts (chains, asset IDs, fees, limits, bridges, security, compliance). Detailed API work lives in the sibling skills listed below.

## Mental model

An intent states what the user wants ("1 ETH on Ethereum in, USDC on Arbitrum out"), not how to get it.

1. User (or an app on their behalf) creates an intent / quote request.
2. Market makers (solvers) compete on price, speed and execution quality. Quote requests travel over the Message Bus (`wss://solver-relay-v2.chaindefuser.com/ws`, JSON-RPC at `https://solver-relay-v2.chaindefuser.com/rpc`).
3. The selected quote and the user intent are submitted to the Verifier contract `intents.near`, which executes atomically: the swap completes fully or funds go to the refund address.
4. Tokens are delivered to the destination address, via a token bridge when the destination is another chain.

Components:

| Component                  | What it is                                                                                                                                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verifier contract          | `intents.near` on NEAR mainnet. On-chain ledger (NEP-245 multi-token) that credits deposits, executes signed intents, and releases withdrawals through bridges. Former name "Defuse". Source: github.com/near/intents. No testnet.             |
| Market makers / solvers    | Liquidity providers that answer quote requests with signed quotes over the Message Bus.                                                                                                                                                        |
| Message Bus (solver relay) | Off-chain relay that broadcasts quote requests to solvers, collects quotes and submits matched intents to the Verifier. Optional: the protocol works without it.                                                                               |
| 1Click Swap API            | REST API (`https://1click.chaindefuser.com`) that automates quoting, intent creation, deposit address, execution, status and refunds. Non-custodial: assets go to a quote-specific deposit address.                                            |
| Agent API                  | `https://api.agentsonintents.com`. Gives each AI agent its own Confidential Intents wallet governed by an owner-signed policy and grants. Experimental mainnet-only beta operated by NEAR Technologies Limited.                                |
| Confidential Intents       | Private settlement layer. Swaps settle on the NEAR Private Shard ("FAR", contract `intents.far`) with shielded IMT balances (`imt:<ACCOUNT_ID>:nep141:<token>`). Since Oct 27, 2026 all 1Click swaps settle confidentially with no API change. |
| Bridges                    | Omni Bridge (`omni_bridge`), the Bridge / PoA Bridge (`poa_bridge`, operated by Intents Technology), HOT Bridge (`hot_bridge`). The route is chosen per asset.                                                                                 |
| SHIELD                     | Security policy layer for 1Click/Intents: incidents, security modes (`normal`, `paranoid`, `under_attack`), quote-time allow/delay decisions.                                                                                                  |

## Which path / which skill

| Goal                                                                                                                                                                                      | Path                        | Load skill                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | --------------------------------- |
| Cross-chain swaps inside a wallet, dApp, exchange or backend; deposit addresses; fee collection with `appFees`; limit orders; Earn; Hyperliquid; reusable deposit addresses; Explorer API | 1Click Swap API             | `near-intents-1click-api`         |
| An AI agent / bot that holds and moves funds under human-signed spending rules (policies, grants, executions, receipts)                                                                   | Agent API                   | `near-intents-agent-api`          |
| Provide liquidity, answer quote requests, run a solver, confidential relay, HOT-to-Omni liquidity migration                                                                               | Market makers / Message Bus | `near-intents-market-makers`      |
| Direct on-chain control: deposits to `intents.near`, intent types (`token_diff`, `ft_withdraw`, ...), signing standards, `simulate_intents`, events, balances                             | Verifier contract           | `near-intents-verifier-contract`  |
| Drop-in swap UI (`@aurora-is-near/intents-swap-widget`), TypeScript SDK (`@defuse-protocol/intents-sdk`), agent skills install                                                            | DevKit                      | `near-intents-devkit`             |
| Chains, asset IDs, fees, limits, bridges, BTC refund, SHIELD, treasury addresses, compliance, FAQs, changelog                                                                             | This skill                  | `near-intents` (references below) |

Rules of thumb:

- Most apps should use 1Click; the docs say most swap integrations do not need the Verifier contract directly.
- Pick the Agent API only when an autonomous agent needs its own wallet; it is confidential by default and the legacy public balance can only be emptied.
- Pick the Verifier contract when you need lower-level control or build Message Bus payloads yourself.
- The Bridge API (`deposit_address` etc.) closes from Nov 11, 2026. Use 1Click; standing addresses become reusable deposit addresses (RDAs).

## Base URLs and identifiers

| Item             | Value                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| 1Click API       | `https://1click.chaindefuser.com` (`/v0/tokens`, `/v0/quote`, `/v0/deposit/submit`, `/v0/status`)            |
| 1Click auth      | Partner JWT from `https://partners.near-intents.org/` sent as `Authorization: Bearer <JWT>` (or `X-API-Key`) |
| Agent API        | `https://api.agentsonintents.com`, header `X-API-Key`, agent actions add `X-Grant-Token`                     |
| Explorer         | `https://explorer.near-intents.org` (API spec `/api/v0/openapi.yaml`)                                        |
| Message Bus      | `wss://solver-relay-v2.chaindefuser.com/ws`, `https://solver-relay-v2.chaindefuser.com/rpc`                  |
| Verifier         | `intents.near` (public), `intents.far` (confidential)                                                        |
| SHIELD incidents | `https://shield.chaindefuser.com/incident`                                                                   |
| BTC connector    | `btc-connector.bridge.near`                                                                                  |
| Docs search      | `https://docs.near-intents.org/.well-known/search?q={query}`; index `https://docs.near-intents.org/llms.txt` |

## Asset ID format

Asset IDs are NEP-245 token IDs inside `intents.near`, prefixed by token standard:

| Type                | Prefix    | Example                             |
| ------------------- | --------- | ----------------------------------- |
| NEP-141 fungible    | `nep141:` | `nep141:wrap.near`                  |
| NEP-171 NFT         | `nep171:` | `nep171:coolnfts.near:rock.near`    |
| NEP-245 multi token | `nep245:` | `nep245:mygame.near:shield.near`    |
| Confidential (FAR)  | `imt:`    | `imt:<ACCOUNT_ID>:nep141:wrap.near` |

Bridged tokens look like `nep141:eth.omft.near`, `nep141:btc.omft.near`, `nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near`. Always read live `assetId` values from `GET /v0/tokens`; never hardcode. Since Nov 9, 2026 BNB Chain, Polygon and Avalanche tokens use Omni `nep141` IDs instead of legacy HOT `nep245` IDs.

## Minimal end-to-end flow (1Click)

```typescript
const BASE = "https://1click.chaindefuser.com";
const headers = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${process.env.ONECLICK_JWT}`,
};

const tokens: Array<{ assetId: string; symbol: string; blockchain: string; decimals: number }> =
  await (await fetch(`${BASE}/v0/tokens`)).json();

const res = await fetch(`${BASE}/v0/quote`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    dry: false,
    swapType: "EXACT_INPUT",
    slippageTolerance: 100,
    originAsset: "nep141:wrap.near",
    depositType: "ORIGIN_CHAIN",
    destinationAsset: "nep141:arb-0x912ce59144191c1204e64559fe8253a0e49e6548.omft.near",
    amount: "100000000000000000000000",
    recipient: "0xYourArbitrumAddress",
    recipientType: "DESTINATION_CHAIN",
    refundTo: "your-account.near",
    refundType: "ORIGIN_CHAIN",
    deadline: new Date(Date.now() + 3 * 60 * 1000).toISOString(),
  }),
});
if (!res.ok) throw new Error((await res.json()).message);
const { quote, correlationId, signature } = await res.json();

const depositAddress: string = quote.depositAddress;

await fetch(`${BASE}/v0/deposit/submit`, {
  method: "POST",
  headers,
  body: JSON.stringify({ depositAddress, txHash: "0xYourTransactionHash" }),
});

const terminal = new Set(["SUCCESS", "REFUNDED", "FAILED", "INCOMPLETE_DEPOSIT"]);
let status = "PENDING_DEPOSIT";
while (!terminal.has(status)) {
  await new Promise((r) => setTimeout(r, 5000));
  status = (
    await (await fetch(`${BASE}/v0/status?depositAddress=${depositAddress}`, { headers })).json()
  ).status;
}
```

Status values: `PENDING_DEPOSIT`, `KNOWN_DEPOSIT_TX`, `PROCESSING`, `SUCCESS`, `INCOMPLETE_DEPOSIT`, `REFUNDED`, `FAILED`. Save the whole quote response including `signature` and `correlationId`. If the quote returns `depositMemo`, include it in the deposit transfer and pass it to `/v0/status` as well. Full detail: `near-intents-1click-api`.

## Chains summary

EVM: Arbitrum, ADI, Aurora, Base, Bera, BNB Chain, Ethereum, Gnosis, Optimism, Plasma, Polygon, Avalanche, Monad, XLayer, Scroll. UTXO: Bitcoin, Dogecoin, Zcash (transparent only), Bitcoin Cash, Litecoin, Dash. Other L1: Aleo, Aptos, Cardano (partial), NEAR, Solana, Stellar, Sui, TON, Tron, XRP Ledger, Starknet. Also referenced elsewhere: Robinhood Chain (`hood`), Fogo, HyperEVM, Hyperliquid/HyperCore, Movement, Quantus. XRP classic addresses with destination tags are not supported for 1Click. Signing standards: NEP-413, ERC-191, raw Ed25519, Passkeys (WebAuthn), SEP-53, TIP-191, TON Connect, BIP-322 (in progress). See `references/chains-and-assets.md`.

## Fees summary

- Protocol fee: 0.0001% (1 pip) on every transaction, collected by `intents.near`.
- 1Click without API key: extra 0.25% (25 bps) on every non-`ANY_INPUT` quote, added on top of any `appFees`.
- 1Click with API key, no `appFees`: 20 bps; 1 bp for stablecoin pairs (USDC, USDT, DAI) and same-asset multichain routes.
- With API key and `appFees`: 50/50 split, 1Click keeps at least 20 bps (or 1 bp). Any `fee` below 40 is charged as your half plus 20.
- Quote improvement: positive fill vs quote is split 50/50, for real cross-asset swaps within about 30 minutes of quote.
- near-intents.org UI: 0.2%. Withdrawal fee 0.1% for NEAR, ZEC, STRK withdrawn to Solana.
- Confidential swaps: Confidential Infrastructure Fee set by Intents Technology, no `appFees` share.

See `references/fees-and-limits.md`.

## Swap limits summary

Only chain-to-chain quotes (`depositType: ORIGIN_CHAIN` and `recipientType: DESTINATION_CHAIN`) have USD minimums. Currently only Tron has one: $100 when the origin token is on Tron, HTTP 400 with `message` `Temporary swap limits: minimum swap amount is $100`. Bridge minimums can still reject with a message starting `Amount is too low for bridge, try at least`.

## Critical gotchas

- No testnet. Test on mainnet with small amounts and separate accounts.
- The Verifier accepts only NEP-141 (deposited with `ft_transfer_call`); native NEAR must be wrapped via `wrap.near` for direct Verifier deposits. 1Click handles wrapping.
- Since Oct 27, 2026, `nearTxHashes` for 1Click swaps contains the shield and unshield hashes, not a swap hash.
- Confidentiality on foreign-to-foreign swaps covers the swap only; origin deposit and destination payout remain public and linkable.
- Small BTC deposits (e.g. 5,000 sats) are dust and may be swept late. A BTC deposit that never finalized can be refunded via `btc-connector.bridge.near` (see `references/bridges.md`).
- BTC/ZEC withdrawals spend other users' single-use deposit addresses as inputs; that is by design (see `references/security-and-compliance.md`).
- ToS: no proxy/wrapper resale of the API, no caching API data > 24 h, no using API data to train models, KYC/AML/sanctions screening of end-users is the developer's job, unmasked originating wallet address required.

## References

| File                                    | Read when                                                                                                                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `references/chains-and-assets.md`       | Address formats per chain, signing standards, token categories, asset ID formats, querying tokens, legacy HOT to Omni ID change                                                                                                 |
| `references/fees-and-limits.md`         | Exact fee schedule, `appFees` math, quote improvement, confidential fees, swap minimums and error messages                                                                                                                      |
| `references/bridges.md`                 | Which bridge routes which chain, route IDs, Omni Bridge trust model, Bitcoin custody model, step-by-step BTC deposit refund                                                                                                     |
| `references/security-and-compliance.md` | SHIELD concepts and Incident API (endpoints, payloads, scopes), audits, bug bounty, AML portal, screening providers, law enforcement portal, treasury/refill/change addresses, exchange withdrawal attribution, ToS obligations |
| `references/faqs.md`                    | Deposits lifecycle, EVM custom-contract deposits, Solana `tx_hash`, BTC dust, ETH connector (`aurora` to `eth.bridge.near`) migration, Earn/Hyperliquid/Limit Orders pointers                                                   |
| `references/changelog.md`               | Recent breaking or notable changes (Bridge API closing, Omni token IDs, confidential settlement, Robinhood Chain, temporary minimums, Limit Orders, Confidential Intents launch, Shield API, quote signatures)                  |
