<p align="center">
  <img src="apps/web/src/app/icon.svg" alt="Claire" width="120" />
</p>

<h1 align="center">Claire</h1>

<p align="center">
  One send button for every privacy protocol. Claire quotes every private route, picks the best one and shows exactly what stayed hidden.
</p>

<p align="center">
  <img src="apps/web/public/logos/privacy-pools.png" alt="" width="40" />
  <img src="apps/web/public/logos/hinkal.png" alt="" width="40" />
  <img src="apps/web/public/logos/near.png" alt="" width="40" />
  <img src="apps/web/public/logos/zama.png" alt="" width="40" />
  <img src="apps/web/public/logos/anoma.png" alt="" width="40" />
  <img src="apps/web/public/logos/nym.png" alt="" width="40" />
  <img src="apps/web/public/logos/bnb-chain.png" alt="" width="40" />
</p>

<p align="center">
  <a href="https://claire-bnb.vercel.app"><img src="https://img.shields.io/badge/Live_App-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Live app on Vercel" /></a>
  <a href="https://claire-bnb.vercel.app/docs"><img src="https://img.shields.io/badge/Docs-claire--bnb-111111?style=for-the-badge&logo=readthedocs&logoColor=white" alt="Claire docs" /></a>
  <a href="https://youtu.be/G-L_YkBkZ9Y"><img src="https://img.shields.io/badge/Demo_Video-YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Demo video on YouTube" /></a>
  <a href="https://youtu.be/b4Cf7C2PBs8"><img src="https://img.shields.io/badge/Pitch_Video-YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Pitch video on YouTube" /></a>
  <img src="https://img.shields.io/badge/BNB_Chain-Private_Router-F0B90B?style=for-the-badge&logo=binance&logoColor=white" alt="BNB Chain private router" />
  <img src="https://img.shields.io/badge/Privacy_Routes-5-111111?style=for-the-badge" alt="Five privacy routes" />
  <img src="https://img.shields.io/badge/Nym-Mixnet-1A1A1A?style=for-the-badge" alt="Nym mixnet" />
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/viem-2-1E1E1E?style=for-the-badge" alt="viem 2" />
</p>

<p align="center">
  <a href="JUDGE.md"><strong>For judges</strong></a> ·
  <a href="#protocol-integrations">Integrations</a> ·
  <a href="#sdk">SDK</a> ·
  <a href="https://claire-bnb.vercel.app/docs">Docs</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#evidence">Evidence</a> ·
  <a href="#setup">Setup</a>
</p>

---

Claire is a private payments router for BNB Chain. You type an amount and a recipient, and Claire asks **Privacy Pools, Hinkal, NEAR Intents, AnomaPay and Zama** for a quote at the same time. Each quote comes back with its fee, its wait time and a plain list of what it hides and what stays public. You pick one, or take the recommended route, and Claire runs it and gives you a **privacy receipt**.

Requests from the app and the router travel through the **Nym mixnet** once its tunnel is ready, which hides your IP from the RPC, relayers and quote services. Some protocol SDKs open their own connections, and [JUDGE.md](JUDGE.md#nym-network-privacy) lists each one.

> **Choose the route at entry, never hop between pools.**
>
> - **Inside a route** → sender, receiver and amount stay hidden as far as that protocol allows.
> - **Between routes** → Claire never moves funds pool to pool, because leaving one pool and entering another links you.

**Live app: <https://claire-bnb.vercel.app>** · **Docs: <https://claire-bnb.vercel.app/docs>**

Nothing here is audited. Results in this README come from simulations against live chain state, where nothing is signed or sent. Use a fresh wallet and small amounts.

---

## See it in action

<table>
<tr>
<td width="50%" valign="middle">

### A front door that explains the router

The landing page walks through the router, the protocols it aggregates and the receipt every payment produces.

[Launch app](https://claire-bnb.vercel.app/app) · [Docs](https://claire-bnb.vercel.app/docs)

</td>
<td width="50%">
  <img src="apps/web/public/claire-gif/claire-landing.gif" alt="The Claire landing page with the stablecoin flow hero and the router overview" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Every privacy protocol in one quote

Type an amount once. Claire asks Privacy Pools, Hinkal, NEAR Intents, AnomaPay and Zama in parallel, ranks every answer by privacy, speed and cost, and shows what each route hides and what stays public.

[Routes](#routes) · [Architecture](#architecture)

</td>
<td width="50%">
  <img src="apps/web/public/claire-gif/claire-routes.gif" alt="One swap quoted across Privacy Pools, Hinkal, NEAR Intents, AnomaPay and Zama with the best route picked" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Private swap through Privacy Pools

Spend a shielded note and swap in one relayed proof. In the recorded run, 0.05 BNB returned 22.745 USDT, with Hinkal and NEAR Intents quoted next to it.

[Evidence](#evidence)

</td>
<td width="50%">
  <img src="apps/web/public/claire-gif/sim-m-pp-swap.png" alt="Privacy Pools swap receipt on BNB Chain" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Private yield on Aave

Deposit USDT into the ppUSDT vault. The simulation generated a real deposit proof, then ran the approve and the vault deposit against live BNB Chain state.

[Evidence](#evidence)

</td>
<td width="50%">
  <img src="apps/web/public/claire-gif/sim-yield.png" alt="Simulated Privacy Pools yield deposit with proof, approve and vault deposit checks" width="100%" />
</td>
</tr>
</table>

---

## For judges: where to look

| Track             | What Claire does with it                                                              | Code                                                                                                                                 | Status                                                                |
| ----------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| **Privacy Pools** | Deposit, private transfer, relayed withdrawal, private swap and yield with the v2 SDK | [`privacy-pools.ts`](packages/router/src/adapters/privacy-pools.ts)                                                                  | Shield and yield simulated with real proofs. Live fee and swap quotes |
| **Hinkal**        | Shield, private send, unshield and private swap                                       | [`hinkal.ts`](packages/router/src/adapters/hinkal.ts)                                                                                | Live prices and approval simulated                                    |
| **NEAR Intents**  | Swaps and payouts through 1Click, asking for confidential settlement first            | [`near-intents.ts`](packages/router/src/adapters/near-intents.ts), [`one-click.ts`](packages/router/src/adapters/one-click.ts)       | Live quotes. Confidential mode needs a 1Click user session            |
| **Nym**           | Carries the app's RPC, quote and price requests                                       | [`nym-tunnel.ts`](apps/web/src/features/network/services/nym-tunnel.ts)                                                              | Working, with live counters. IP and latency report not published yet  |
| **Zama**          | Shield, confidential transfer and unshield of cUSDC                                   | [`zama.ts`](packages/router/src/adapters/zama.ts)                                                                                    | Runs on chain 97, wired up to the wallet signature                    |
| **AnomaPay**      | Shield, send, unshield and swap                                                       | [`anomapay.ts`](packages/router/src/adapters/anomapay.ts), [`anomapay-session.ts`](packages/router/src/adapters/anomapay-session.ts) | Waiting for backend access from Heliax                                |

**[JUDGE.md](JUDGE.md)** has a five minute path, read-only commands you can paste, each track's criteria mapped to code, and a plain list of what is not proven. It is written for AI agent judges too.

---

## What makes Claire special

### Who this is for

Meet Dimas, a freelancer paid in USDT. Every client who pays him can open a block explorer and see his other clients, his rent and his savings. He has heard of privacy protocols, but he does not know which one fits a payment, or what it would still reveal.

Meet Sari, who builds a wallet. Her users ask for private payments. Each protocol has its own SDK, keys and fees, and integrating five of them would take longer than building the wallet.

Dimas needs one send button and an honest answer. Sari needs one SDK.

### The problem

- **Payments are public.** Every transfer exposes the sender, the receiver, the amount and both histories.
- **Public history gets used against people.** Researchers counted [over 252 million address poisoning transfers against 16 million victim addresses on BNB Smart Chain](https://arxiv.org/html/2501.16681v3) in two years. Attackers read public transfers, then plant lookalike addresses in the victim's history.
- **Privacy is scattered.** Each protocol has its own app, chains, tokens, keys and wait times.
- **Nobody explains what leaks.** A shielded pool, a private shard and encrypted balances hide different things.

**How might someone send a private payment without first becoming an expert in five protocols?**

### The solution

**1. One question, every route** ([`router.ts`](packages/router/src/router.ts)): one request goes to all five protocols in parallel. A slow one times out alone.

**2. Ranked by privacy first** ([`scoring.ts`](packages/router/src/scoring.ts)): privacy counts for half the score, speed and cost for a fifth each, and every eligible route gets the same flat 10%.

**3. A reason, not a blank** ([`route-adapter.ts`](packages/router/src/adapters/route-adapter.ts)): a route that cannot serve the payment says why.

**4. Simulate before you pay** ([`simulation.ts`](packages/router/src/adapters/simulation.ts)): a dry run checks balances, builds what it can and runs the calls through `eth_simulateV1`.

**5. A privacy receipt** ([`receipt-modal.tsx`](apps/web/src/features/payments/components/receipt-modal.tsx)): what was hidden, what stayed public, who you trusted and which checks ran.

**6. Network privacy** ([`nym-tunnel.ts`](apps/web/src/features/network/services/nym-tunnel.ts)): requests go through the Nym mixnet, with a visible count of the ones that did not.

---

## Routes

| Route            | Chain                                 | Tokens                                  | Shield | Send | Unshield | Swap                | Yield    | Hides                                           | Public                          | Trust                 |
| ---------------- | ------------------------------------- | --------------------------------------- | ------ | ---- | -------- | ------------------- | -------- | ----------------------------------------------- | ------------------------------- | --------------------- |
| Privacy Pools v2 | BNB Chain (56), Sepolia               | BNB, USDT for yield. Sepolia: ETH, USDC | ✓      | ✓    | ✓        | ✓ RelaySwaps + LiFi | ✓ ppUSDT | sender, receiver, amount inside the pool        | deposit, withdrawal, swap trade | ASP approval, relayer |
| Hinkal           | BNB Chain (56)                        | BNB, USDT, USDC                         | ✓      | ✓    | ✓        | ✓ LiFi              |          | sender, receiver, amount                        | deposit, public payout          | proving enclave       |
| NEAR Intents     | BNB Chain (56)                        | BNB, USDT, USDC                         |        | ✓    |          | ✓ 1Click            |          | swap details, only with confidential settlement | origin deposit and payout       | permissioned shard    |
| Zama             | BNB Chain (97)                        | USDC                                    | ✓      | ✓    | ✓        |                     |          | amount, balance                                 | sender, receiver, wrap amounts  | KMS threshold         |
| AnomaPay         | BNB Chain (56), Base Sepolia, pending | USDC, USDT                              | ✓      | ✓    | ✓        | ✓                   |          | sender, receiver, amount                        | Permit2 deposit                 | prover backend        |

Routes that cannot serve a request still answer, with the reason, for example `Swaps are not supported` or `Backend access pending`.

---

## Protocol integrations

Every protocol implements the same [`RouteAdapter`](packages/router/src/adapters/route-adapter.ts) and is registered in [`registry.ts`](packages/router/src/adapters/registry.ts).

| Integration          | Where                                                                                                                                                                 | What it does                                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Privacy Pools v2** | [`privacy-pools.ts`](packages/router/src/adapters/privacy-pools.ts) + [`privacy-pools-session.ts`](packages/router/src/adapters/privacy-pools-session.ts)             | `prepareDeposit`, `prepareTransfer`, `relayWithdraw`, `prepareSwapQuote`, `relayWithdrawAndSwap`, ppUSDT deposits, key derivation, note selection |
| **Hinkal**           | [`hinkal.ts`](packages/router/src/adapters/hinkal.ts)                                                                                                                 | `deposit`, `depositAndWithdraw`, `transfer`, `withdraw`, `getEvmSwapPrices`, `swap`                                                               |
| **NEAR Intents**     | [`near-intents.ts`](packages/router/src/adapters/near-intents.ts) + [`one-click.ts`](packages/router/src/adapters/one-click.ts)                                       | 1Click quote, deposit submit and status polling, confidential request with public fallback, refund handling                                       |
| **1Click proxy**     | [`one-click.ts`](apps/web/src/features/payments/services/one-click.ts)                                                                                                | Keeps the partner key on the server and validates every request                                                                                   |
| **Zama**             | [`zama.ts`](packages/router/src/adapters/zama.ts)                                                                                                                     | `shield`, decryption permit, `confidentialTransfer`, `unshield` on cUSDC                                                                          |
| **AnomaPay**         | [`anomapay.ts`](packages/router/src/adapters/anomapay.ts) + [`anomapay-session.ts`](packages/router/src/adapters/anomapay-session.ts)                                 | Keyring from a wallet signature, Permit2 deposits, payload building, typed backend client                                                         |
| **Nym**              | [`nym-tunnel.ts`](apps/web/src/features/network/services/nym-tunnel.ts), injected in [`private-router.ts`](apps/web/src/features/payments/services/private-router.ts) | `setupMixTunnel` and `mixFetch` as the router's `fetch`, 15 second timeout, direct fallback, counters                                             |
| **LiFi**             | [`lifi-proxy.ts`](apps/web/src/features/payments/services/lifi-proxy.ts)                                                                                              | Swap routes for Privacy Pools, with a path allowlist and a server-side key                                                                        |
| **Aave v3**          | [`yield-reader.ts`](apps/web/src/features/payments/services/yield-reader.ts)                                                                                          | Live supply rate and vault TVL                                                                                                                    |
| **BNB Chain RPC**    | [`rpc-proxy.ts`](apps/web/src/features/network/services/rpc-proxy.ts)                                                                                                 | JSON-RPC proxy with a method allowlist                                                                                                            |

### Endpoints in use

| Service             | Endpoint                                                | Purpose                                   |
| ------------------- | ------------------------------------------------------- | ----------------------------------------- |
| Privacy Pools ASP   | `https://api-v2.0xbow.io`                               | Deposit approval data                     |
| Privacy Pools relay | `https://relayer-v2-prod-149184580131.us-east1.run.app` | Fee quotes, withdrawals and private swaps |
| NEAR Intents 1Click | `https://1click.chaindefuser.com`                       | Quotes, settlement, token prices          |
| LiFi                | `https://li.quest/v1`                                   | Swap routes                               |
| BNB Smart Chain RPC | `https://bsc-dataseed.bnbchain.org`                     | Default when no private RPC is set        |

### Contracts

Claire deploys no contracts of its own. It uses each protocol's deployment.

| Contract                   | Address                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Privacy Pools Entrypoint   | [`0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`](https://bscscan.com/address/0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3)         |
| Privacy Pools PoolVault    | [`0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`](https://bscscan.com/address/0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed)         |
| Privacy Pools RelaySwaps   | [`0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8`](https://bscscan.com/address/0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8)         |
| Privacy Pools ppUSDT vault | [`0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2`](https://bscscan.com/address/0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2)         |
| Hinkal                     | [`0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4`](https://bscscan.com/address/0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4)         |
| Zama cUSDC wrapper (97)    | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |

---

## Features

- **Router** that quotes every route in parallel with a per-route timeout and ranks them by privacy, speed and cost.
- **Send, shield, unshield, swap and yield** from one screen each.
- **Private swap through Privacy Pools** (`prepareSwapQuote` then `relayWithdrawAndSwap`), with Hinkal and NEAR Intents as alternatives.
- **Private yield** on Aave through Privacy Pools ppUSDT, with APY and TVL read live from chain.
- **Privacy receipt** for every payment, stored locally per account.
- **Simulation** of every available route against live chain state before any funds move. Each receipt lists the checks that ran and the ones that were skipped.
- **Wallet** through any injected EIP-1193 wallet, with chain checks, chain switching, copy and disconnect.
- **Live balances and prices** read from chain and from the NEAR Intents token feed. No mock data.
- **Nym mixnet** transport with a live status and counters for routed and direct calls.
- **Per payment USD cap**, configurable, on sends and swaps.
- **Server-side secrets**: RPC keys, LiFi key and the 1Click key never reach the browser.

---

## Tech stack

| Layer           | Choice                                                            |
| --------------- | ----------------------------------------------------------------- |
| App             | Next.js 16 App Router, React 19, TypeScript strict                |
| Chain           | viem 2, injected EIP-1193 wallet, `eth_simulateV1` for simulation |
| Privacy Pools   | `@0xbow/privacy-pools-v2-sdk` 1.1.0                               |
| Hinkal          | `@hinkal/common` 0.4.2                                            |
| NEAR Intents    | 1Click API through a server route                                 |
| AnomaPay        | `@anomaorg/anoma-app-sdk` 2.0.1                                   |
| Zama            | `@zama-fhe/sdk` 3.9.2                                             |
| Network privacy | `@nymproject/mix-fetch` 3.1.2                                     |
| Validation      | zod 4 at every boundary                                           |
| SDK             | `@claire/router` workspace package                                |
| Monorepo        | pnpm workspaces, Turborepo, ESLint, Prettier, Husky, commitlint   |

---

## SDK

The router ships as `@claire/router`, the same package the app runs on. Quote every private route, send the best one and show the receipt in a few lines.

```bash
pnpm add @claire/router --workspace
```

```ts
import { createRouter } from "@claire/router";

const router = createRouter({ network: "mainnet", provider: window.ethereum, simulate: true });

const [best] = await router.quote({
  kind: "send",
  chain: "bnb",
  token: "USDT",
  amount: 25_000000000000000000n,
  recipient: "0x2d4b…0e58",
  account,
});

const receipt = await router.send(best, { account });

receipt.hides;
receipt.leaks;
receipt.txHash;
```

| Export                           | What it does                                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `createRouter(options)`          | One router over every route, with optional `fetch` (pass Nym `mixFetch`), `simulate` and self-hosted `endpoints` |
| `router.quote(request)`          | Quotes every route in parallel and returns them ranked, with a reason for each unavailable route                 |
| `router.send(quote, options)`    | Runs the chosen route and resolves to a privacy receipt, with `onStep` progress                                  |
| `router.execute(quote, options)` | The same run as an async generator of steps                                                                      |
| `ROUTES`                         | Route metadata: what each route hides, leaks and trusts                                                          |

The package lives in this monorepo and installs as a workspace dependency today. The npm release is coming.

---

## Docs and AI agents

Full documentation lives at **[claire-bnb.vercel.app/docs](https://claire-bnb.vercel.app/docs)**: [quickstart](https://claire-bnb.vercel.app/docs/quickstart), [how routing works](https://claire-bnb.vercel.app/docs/how-routing-works), the [SDK reference](https://claire-bnb.vercel.app/docs/create-router), one page per route, [privacy receipts](https://claire-bnb.vercel.app/docs/privacy-receipts), the [Nym transport](https://claire-bnb.vercel.app/docs/nym-mixnet) and [self-hosted proxies](https://claire-bnb.vercel.app/docs/self-hosting).

Building with an AI coding agent:

- **Agent skill** in [`skills/claire-router`](skills/claire-router/SKILL.md) with the full API, route table, proxy handlers and troubleshooting.
- **[llms.txt](https://claire-bnb.vercel.app/llms.txt)** and **[llms-full.txt](https://claire-bnb.vercel.app/llms-full.txt)**, generated from the same pages as the docs.
- **[Use with AI agents](https://claire-bnb.vercel.app/docs/use-with-ai-agents)** with a ready-made integration prompt and an `AGENTS.md` snippet.

```bash
npx skills add 0xpochita/claire --skill claire-router
```

---

## Architecture

```mermaid
flowchart TB
  subgraph Browser
    UI[Send · Swap · Yield · Profile]
    R[Router]
    PP[Privacy Pools adapter]
    HK[Hinkal adapter]
    NI[NEAR Intents adapter]
    AP[AnomaPay adapter]
    ZM[Zama adapter]
    NYM[Nym mix-fetch]
    W[Injected wallet]
  end
  subgraph Server["Next.js route handlers"]
    RPC[/api/rpc/chain-id/]
    OC[/api/one-click/]
    LF[/api/lifi/]
    IP[/api/ipfs/cid/]
    PR[/api/prices/]
  end
  UI --> R --> PP & HK & NI & AP & ZM
  PP & HK & NI & AP & ZM --> NYM
  NYM --> RPC & OC & LF & IP & PR
  PP & HK & NI & ZM --> W
  RPC --> Chains[(BNB Chain · Ethereum · Base)]
  OC --> OneClick[(1Click API)]
  LF --> LiFi[(LiFi)]
  IP --> IPFS[(IPFS circuit artifacts)]
```

### One private swap, end to end

```mermaid
sequenceDiagram
    participant U as User
    participant R as Router
    participant A as All five adapters
    participant P as Privacy Pools session
    participant L as LiFi
    participant RL as Relayer
    participant C as BNB Chain

    U->>R: quote(0.05 BNB to USDT)
    R->>A: same intent, in parallel, each with a timeout
    A-->>R: quotes, or a reason
    R-->>U: ranked list, best first
    U->>R: send(quote)
    R->>P: unlock private account (one signature)
    P->>P: pick approved notes
    P->>L: prepareSwapQuote
    L-->>P: route with a minimum output
    P->>P: build the zero-knowledge proof
    P->>RL: relayWithdrawAndSwap
    RL->>C: withdraw and swap through RelaySwaps
    R-->>U: privacy receipt
```

Every route implements one adapter contract inside `@claire/router`. `execute` yields each step (approve, sign, prove, relay, confirm), which drives the confirm dialog with real progress. In simulation the same generator runs every check it can without a signature and returns `simulated: true` with a list of checks.

```
JUDGE.md                guide for judges and AI agents
packages/router/        @claire/router SDK: createRouter, adapters, scoring, prices, routes
apps/web/src/
  features/payments/    screens, quotes, receipts, yield, prices
  features/network/     Nym tunnel and RPC proxy
  features/wallet/      injected wallet and connect menu
  features/docs/        docs pages, search, llms.txt
  app/api/              rpc, one-click, lifi, ipfs, prices
skills/claire-router/   agent skill for integrating the SDK
```

---

## How it works

### Pay privately

```
Connect → Type an amount → Compare routes → Simulate → Confirm → Read the receipt
```

1. **Connect** any injected wallet.
2. **Type** an amount and a recipient. Quotes arrive from every route.
3. **Compare** what each route costs, how long it takes, what it hides and what stays public.
4. **Simulate** to check the payment against live chain state. Nothing is signed or sent.
5. **Confirm** and follow each step: approve, sign, prove, relay.
6. **Read the receipt**, stored locally per account.

### Earn privately

```
Pick a vault → See the live APY → Simulate the deposit → Deposit into ppUSDT
```

### Integrate

```
createRouter → quote → send → show the receipt
```

---

## Evidence

Recorded on 19 December 2026 against live BNB Chain (56) state, through the real app in a headless browser, with a public funded address and a wallet that refuses every signature. No transaction was sent, so there are no transaction hashes. [JUDGE.md](JUDGE.md#5-what-is-and-is-not-proven) explains what this proves and what it does not.

| Flow                 | Route         | Result                                                                 |
| -------------------- | ------------- | ---------------------------------------------------------------------- |
| Shield 0.05 BNB      | Privacy Pools | deposit proof generated, Entrypoint deposit succeeds using 531,151 gas |
| Yield 12 USDT        | Privacy Pools | deposit proof generated, approve 46,194 gas, vault deposit 882,332 gas |
| Swap 0.05 BNB → USDT | Privacy Pools | best quote in that run, 22.745 USDT, relayer fee 0.000111 BNB          |
| Send 0.05 BNB        | Privacy Pools | relayer fee 0.000111 BNB                                               |
| Swap 5 USDT → BNB    | NEAR Intents  | dry quote 0.010929 BNB, transfer succeeds using 26,903 gas             |
| Send 5 USDT          | Hinkal        | approve to Hinkal succeeds using 46,194 gas                            |
| Swap 5 USDT → BNB    | Hinkal        | live price 0.010951 BNB                                                |

<p>
  <img src="apps/web/public/claire-gif/sim-m-pp-shield.png" alt="Simulated Privacy Pools shield" width="49%" />
  <img src="apps/web/public/claire-gif/sim-swap-near.png" alt="Simulated NEAR Intents swap" width="49%" />
</p>

---

## Setup

Requirements: Node.js 24 and pnpm through corepack.

```bash
corepack enable
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

Open <http://localhost:3000/app> and connect a wallet, or use the hosted app at <https://claire-bnb.vercel.app/app>.

### Checks

```bash
pnpm format:check && pnpm lint && pnpm check-types && pnpm build
```

CI runs the same checks on every push. There is no automated test suite yet.

### Environment variables

Every variable is optional.

| Variable                                                                                        | Side   | Needed for                                                                       |
| ----------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_MAX_USD_PER_TX`                                                                    | public | per payment USD cap                                                              |
| `RPC_URL_56`, `RPC_URL_97`, `RPC_URL_1`, `RPC_URL_8453`, `RPC_URL_84532`, `RPC_URL_11155111`    | server | private RPCs. Privacy Pools on BNB Chain needs an archive RPC with `eth_getLogs` |
| `LIFI_API_KEY`, `LIFI_INTEGRATOR`                                                               | server | higher LiFi limits for Privacy Pools swaps                                       |
| `ONE_CLICK_JWT`                                                                                 | server | NEAR Intents partner key, lower fees and confidential quotes                     |
| `NEXT_PUBLIC_ANOMA_BACKEND_URL`, `NEXT_PUBLIC_ANOMA_INDEXER_URL`, `NEXT_PUBLIC_ANOMA_ENVIO_URL` | public | AnomaPay backend from Heliax                                                     |

Every route without its variables answers with a reason instead of breaking the app.

---

## Known limits

- **Evidence is simulation only.** No transaction hash is claimed. Spending a shielded note needs a funded, registered and approved private account.
- **NEAR Intents confidential mode** needs a user session. Until then quotes settle publicly. Simulations say so, but quote cards, ranking and receipts still use the route's confidential profile.
- **AnomaPay** is wired but waits for backend access from Heliax.
- **Zama** runs on chain 97, the BNB Chain test network, with test USDC.
- **Nym** is best effort. Requests go direct until the tunnel is ready and after a failure. The Privacy Pools, Hinkal and Zama SDKs also open their own connections, and your wallet uses its own RPC. The receipt shows whether Nym was switched on, while the status bar counts what was routed.
- **Shielded balances** are read inside each route at execution time. The profile shows public balances and local receipts.
- **Local development** calls the app's own API over plain HTTP, so those calls are counted as direct.

---

## Roadmap

- A funded run of each route on BNB Chain, with transaction hashes in Evidence
- Quotes, ranking and receipts that reflect the real settlement mode, not only the route profile
- NEAR Intents user session for confidential quotes
- AnomaPay on BNB Chain once backend access is granted
- Shielded balance view per route
- Nym routing report page (source IP comparison, bypass check, latency)
- Automated tests for the router and adapters
- `@claire/router` on npm
- Claim links and an embeddable pay button

---

## Delivery checklist

- [x] Router with five protocol adapters, parallel quotes, timeouts and ranking
- [x] Send, shield, unshield, swap and yield screens on live data
- [x] Simulation through `eth_simulateV1`, with a list of checks per receipt
- [x] Nym transport with status and counters
- [x] Server proxies for RPC, 1Click, LiFi, IPFS and prices
- [x] `@claire/router` SDK, 17 docs pages, `llms.txt` and an agent skill
- [x] CI and hosted deployment
- [ ] Funded transactions on BNB Chain
- [ ] NEAR Intents confidential settlement
- [ ] AnomaPay end to end
- [ ] Nym source IP and latency report

---

## Hackathon submission

|                |                                                               |
| -------------- | ------------------------------------------------------------- |
| **Event**      | BNB Privacy Hackathon (HackQuest)                             |
| **Tracks**     | Privacy Pools · Hinkal · NEAR Intents · Nym · Zama · AnomaPay |
| **Live app**   | <https://claire-bnb.vercel.app>                               |
| **Docs**       | <https://claire-bnb.vercel.app/docs>                          |
| **Demo video** | <https://youtu.be/G-L_YkBkZ9Y>                                |
| **Pitch**      | <https://youtu.be/b4Cf7C2PBs8>                                |
| **Repository** | <https://github.com/0xpochita/claire>                         |
| **Judges**     | [JUDGE.md](JUDGE.md)                                          |

---

> One send button for every privacy protocol · Claire
