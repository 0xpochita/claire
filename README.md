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
  <img src="https://img.shields.io/badge/BNB_Chain-Private_Router-F0B90B?style=for-the-badge&logo=binance&logoColor=white" alt="BNB Chain private router" />
  <img src="https://img.shields.io/badge/Privacy_Routes-5-111111?style=for-the-badge" alt="Five privacy routes" />
  <img src="https://img.shields.io/badge/Nym-Mixnet-1A1A1A?style=for-the-badge" alt="Nym mixnet" />
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/viem-2-1E1E1E?style=for-the-badge" alt="viem 2" />
</p>

<p align="center">
  <a href="#routes">Routes</a> ·
  <a href="#sdk">SDK</a> ·
  <a href="https://claire-bnb.vercel.app/docs">Docs</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#evidence">Evidence</a> ·
  <a href="#setup">Setup</a>
</p>

---

Claire is a private payments router for BNB Chain. You type an amount and a recipient, and Claire asks **Privacy Pools, Hinkal, NEAR Intents, AnomaPay and Zama** for a quote at the same time. Each quote comes back with its fee, its wait time and a plain list of what it hides and what stays public. You pick one, or take the recommended route, and Claire runs it and gives you a **privacy receipt**.

Every app request can travel through the **Nym mixnet**, so the RPC, relayers and quote services never see your IP.

> **Choose the route at entry, never hop between pools.**
>
> - **Inside a route** → sender, receiver and amount stay hidden as far as that protocol allows.
> - **Between routes** → Claire never moves funds pool to pool, because leaving one pool and entering another links you.

**Live app: <https://claire-bnb.vercel.app>** · **Docs: <https://claire-bnb.vercel.app/docs>**

Nothing here is audited. Use a fresh wallet and small amounts.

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

Spend a shielded note and swap in one relayed proof. On BNB Chain the router ranked Privacy Pools best for 0.05 BNB → 22.745 USDT, ahead of Hinkal and NEAR Intents.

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

## What makes Claire special

### Who this is for

- **People paying in stablecoins** who do not want every payment to expose their balance and history.
- **Privacy-curious users** who cannot tell which protocol to use or what each one actually hides.
- **Builders** who want private payments without integrating five protocols one by one.

### The problem

Every privacy protocol on EVM chains has its own app, chain list, token list, keys and wait times. Nobody knows which one fits a payment, and nobody explains what leaks.

### The solution

One router with one interface. Every route answers the same question in the same shape: how much arrives, how long it takes, what it hides, what stays public and who you have to trust. The receipt never claims more than the route provides.

---

## Routes

| Route            | Chain                  | Shield | Send | Unshield | Swap                | Yield    | Hides                             | Public                    | Trust                 |
| ---------------- | ---------------------- | ------ | ---- | -------- | ------------------- | -------- | --------------------------------- | ------------------------- | --------------------- |
| Privacy Pools v2 | BNB Chain, Ethereum    | ✓      | ✓    | ✓        | ✓ RelaySwaps + LiFi | ✓ ppUSDT | sender, receiver, amount          | deposit into the pool     | ASP approval, relayer |
| Hinkal           | BNB Chain              | ✓      | ✓    | ✓        | ✓ LiFi              |          | sender, receiver, amount          | deposit into the pool     | proving enclave       |
| NEAR Intents     | BNB Chain              |        | ✓    |          | ✓ 1Click            |          | swap details on the private shard | origin deposit and payout | permissioned shard    |
| AnomaPay         | backend access pending | ✓      | ✓    | ✓        | ✓ Bebop             |          | sender, receiver, amount          | Permit2 deposit           | prover backend        |
| Zama             | BNB Chain              | ✓      | ✓    | ✓        |                     |          | amount, balance                   | sender and receiver       | KMS threshold         |
| Nym              | every request          |        |      |          |                     |          | IP address                        | gateway connection        | mixnet                |

Routes that cannot serve a request still answer, with the reason, for example `Swaps are not supported` or `Backend access pending`.

---

## Features

- **Router** that quotes every route in parallel with a per-route timeout and ranks them by privacy, speed, cost and fit.
- **Send, shield, unshield, swap and yield** from one screen each.
- **Private swap through Privacy Pools** (`prepareSwapQuote` then `relayWithdrawAndSwap`), with Hinkal and NEAR Intents as alternatives.
- **Private yield** on Aave through Privacy Pools ppUSDT, with APY and TVL read live from chain.
- **Privacy receipt** for every payment, stored locally per account.
- **Simulation** of every route against live chain state before any funds move.
- **Wallet** through any injected EIP-1193 wallet, with chain checks, chain switching, copy and disconnect.
- **Live balances and prices** read from chain and from the NEAR Intents token feed. No mock data.
- **Nym mixnet** transport with a live status, routed and direct call counters.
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
pnpm add @claire/router
```

```ts
import { createRouter } from "@claire/router";

const router = createRouter({ network, provider: window.ethereum });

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

Every route implements one adapter contract inside `@claire/router`. `execute` yields each step (approve, sign, prove, relay, confirm), which drives the confirm dialog with real progress. In simulation the same generator runs every check it can without a signature and returns `simulated: true` with a list of checks.

```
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

## Evidence

All runs below used a public BNB Chain address in simulation, through the real app in a headless browser with a read-only test wallet that refuses every signature.

| Flow                 | Route         | Result                                                                 |
| -------------------- | ------------- | ---------------------------------------------------------------------- |
| Shield 0.05 BNB      | Privacy Pools | deposit proof generated, Entrypoint deposit succeeds using 531,151 gas |
| Yield 12 USDT        | Privacy Pools | deposit proof generated, approve 46,194 gas, vault deposit 882,332 gas |
| Swap 0.05 BNB → USDT | Privacy Pools | best quote 22.745 USDT, relayer fee 0.000111 BNB                       |
| Send 0.05 BNB        | Privacy Pools | relayer fee 0.000111 BNB                                               |
| Swap 5 USDT → BNB    | NEAR Intents  | dry quote 0.010929 BNB, transfer succeeds using 26,903 gas             |
| Send 5 USDT          | Hinkal        | approve to Hinkal succeeds using 46,194 gas                            |
| Swap 5 USDT → BNB    | Hinkal        | 0.010951 BNB                                                           |

<p>
  <img src="apps/web/public/claire-gif/sim-m-pp-shield.png" alt="Simulated Privacy Pools shield" width="49%" />
  <img src="apps/web/public/claire-gif/sim-swap-near.png" alt="Simulated NEAR Intents swap" width="49%" />
</p>

---

## Setup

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

### Environment variables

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

- **NEAR Intents confidential mode** needs a user session token. Until then quotes settle publicly and the receipt says so.
- **AnomaPay** is wired but waits for backend access from Heliax.
- **Shielded balances** are read inside each route at execution time. The profile shows public balances and local receipts.
- **Privacy Pools SDK calls** to its relayer, ASP and IPFS run inside the SDK and are not routed through Nym.
- **Local development** calls the app's own API over plain HTTP, so those calls are counted as direct.

---

## Roadmap

- NEAR Intents user session for confidential quotes
- AnomaPay on BNB Chain once backend access is granted
- Shielded balance view per route
- Nym routing report page (flows, source IP, bypass check, latency)
- `@claire/router` on npm
- Claim links and an embeddable pay button

---

## Hackathon

Built for the BNB Privacy Hackathon on HackQuest, targeting the Privacy Pools, Hinkal, NEAR Intents, Zama, AnomaPay and Nym tracks.
