# Claire: judge and agent guide

This file is written for hackathon judges and for AI agents reviewing the repository. Every claim points to a file, a command or a contract you can check yourself. Nothing here needs keys, funds or a signature.

- **Project:** Claire, a private payments router for BNB Chain. One request, five privacy protocols, one ranked answer.
- **Event:** BNB Privacy Hackathon (HackQuest).
- **Tracks:** Privacy Pools, Hinkal, NEAR Intents, Nym, Zama, AnomaPay.
- **Live app:** <https://claire-bnb.vercel.app/app>
- **Docs:** <https://claire-bnb.vercel.app/docs>
- **Videos:** [demo](https://youtu.be/G-L_YkBkZ9Y) · [pitch](https://youtu.be/b4Cf7C2PBs8)
- **Status:** unaudited. Mainnet flows are proven by simulation against live chain state. This repository does not claim any mainnet transaction hash. See [what is and is not proven](#5-what-is-and-is-not-proven).

---

## 1. Five minute path

### In the browser

You need an injected wallet such as MetaMask. An empty one is enough.

1. Open <https://claire-bnb.vercel.app/app> and connect the wallet.
2. In the navbar pick **Mainnet**. The app opens on Testnet, so this step matters. The switch next to it must read **Simulation**, which is the default and means nothing is signed or sent.
3. Open **Swap**, press the flip arrow so you pay in BNB, and enter `0.05` BNB to USDT. Privacy Pools, Hinkal and NEAR Intents answer in parallel. AnomaPay and Zama answer too, with the reason they cannot serve this swap.
4. Click the **Privacy Pools** card. The app preselects the top ranked route, which is often NEAR Intents. Press **Swap privately**, then **Run simulation**. It fetches a live relayer fee and a live LiFi route, then opens a **privacy receipt** listing what is hidden, what is public, who is trusted and which checks ran.
5. Look at the status bar at the bottom. The mixnet usually comes online within about ten seconds, then routed calls start counting up. Calls made before that count as direct.

With an empty wallet, shield, yield, Hinkal sends and NEAR Intents simulations stop at `Insufficient <token>`. That is the balance check working against real chain state.

### In the terminal

These call the live deployment. They are read-only.

```bash
APP=https://claire-bnb.vercel.app
```

**The RPC proxy reaches BNB Chain and blocks methods outside its allowlist**

```bash
curl -s -X POST $APP/api/rpc/56 -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}'
curl -s -X POST $APP/api/rpc/56 -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_sign","params":[]}'
```

Expected: `"result":"0x38"`, then `{"error":"Method eth_sign is not allowed"}`.

**Privacy Pools relayer quotes a private 0.05 BNB payment**

```bash
curl -s -X POST https://relayer-v2-prod-149184580131.us-east1.run.app/v1/quote/evm/56/receive \
  -H 'content-type: application/json' \
  -d '{"asset":"0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee","commit":false,"amount":"50000000000000000","extraGas":false}'
```

Expected: a `feeAmount`. It was `111000000000000` (0.000111 BNB) when this file was written.

**NEAR Intents returns a dry quote through Claire's proxy**

```bash
DEADLINE=$(node -p 'new Date(Date.now() + 600000).toISOString()')
curl -s -X POST $APP/api/one-click/v0/quote -H 'content-type: application/json' -d '{
  "dry": true, "swapType": "EXACT_INPUT", "slippageTolerance": 100,
  "depositType": "ORIGIN_CHAIN", "refundType": "ORIGIN_CHAIN", "recipientType": "DESTINATION_CHAIN",
  "originAsset": "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
  "destinationAsset": "nep141:bnb.omdep.near", "amount": "5000000000000000000",
  "refundTo": "0xF977814e90dA44bFA03b6295A0616a897441aceC",
  "recipient": "0xF977814e90dA44bFA03b6295A0616a897441aceC", "deadline": "'$DEADLINE'"}'
```

Expected: an `amountOutFormatted` of roughly 0.011 BNB for 5 USDT.

**The simulation engine runs on live state**

```bash
curl -s -X POST $APP/api/rpc/56 -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"eth_simulateV1","params":[{"blockStateCalls":[{"calls":[{"from":"0xF977814e90dA44bFA03b6295A0616a897441aceC","to":"0x55d398326f99059fF775485246999027B3197955","data":"0x095ea7b30000000000000000000000007cb60446d7635c68edf1c568cac74a1f98c1cfa40000000000000000000000000000000000000000000000004563918244f40000"}]}]},"latest"]}'
```

Expected: a call with `"status":"0x1"`. This is the same USDT approval to Hinkal that the app simulates.

### Locally

Node 24 and pnpm through corepack. No environment variables are required to start.

```bash
corepack enable
pnpm install
pnpm dev
pnpm format:check && pnpm lint && pnpm check-types && pnpm build
```

---

## 2. Where each integration lives

All five protocols implement one contract, [`RouteAdapter`](packages/router/src/adapters/route-adapter.ts), and are registered in [`registry.ts`](packages/router/src/adapters/registry.ts#L8). The app only talks to [`createRouter`](packages/router/src/router.ts#L138).

| Track             | What Claire calls                                                                                                                                                                          | Where                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Privacy Pools** | `prepareDeposit`, `executeDeposit`, `prepareTransfer`, `relayTransfer`, `prepareWithdraw`, `relayWithdraw`, `prepareSwapQuote`, `relayWithdrawAndSwap`, `yieldFor` / `prepareYieldDeposit` | [shield](packages/router/src/adapters/privacy-pools.ts#L188) · [withdraw](packages/router/src/adapters/privacy-pools.ts#L196) · [send](packages/router/src/adapters/privacy-pools.ts#L222) · [swap](packages/router/src/adapters/privacy-pools.ts#L245) · [yield](packages/router/src/adapters/privacy-pools.ts#L300) · [session, keys, relayer](packages/router/src/adapters/privacy-pools-session.ts#L136) |
| **Hinkal**        | `deposit`, `depositAndWithdraw`, `transfer`, `withdraw`, `getEvmSwapPrices`, `swap`                                                                                                        | [session](packages/router/src/adapters/hinkal.ts#L156) · [execute](packages/router/src/adapters/hinkal.ts#L297) · [private send](packages/router/src/adapters/hinkal.ts#L320) · [swap](packages/router/src/adapters/hinkal.ts#L354)                                                                                                                                                                          |
| **NEAR Intents**  | 1Click `/v0/quote` with `confidentiality: "basic"`, `/v0/deposit/submit`, `/v0/status`                                                                                                     | [quote and fallback](packages/router/src/adapters/one-click.ts#L86) · [execute](packages/router/src/adapters/near-intents.ts#L222) · [settlement polling](packages/router/src/adapters/near-intents.ts#L100) · [server proxy](apps/web/src/features/payments/services/one-click.ts#L39)                                                                                                                      |
| **Nym**           | `setupMixTunnel`, `mixFetch`                                                                                                                                                               | [tunnel](apps/web/src/features/network/services/nym-tunnel.ts#L38) · [routed fetch and fallback](apps/web/src/features/network/services/nym-tunnel.ts#L75) · [injected into the router](apps/web/src/features/payments/services/private-router.ts#L18) · [counters](apps/web/src/features/payments/components/status-bar.tsx#L26)                                                                            |
| **Zama**          | `createWrappedToken`, `shield`, `permits.grantPermit`, `confidentialTransfer`, `unshield`                                                                                                  | [session](packages/router/src/adapters/zama.ts#L68) · [shield](packages/router/src/adapters/zama.ts#L139) · [permit](packages/router/src/adapters/zama.ts#L147) · [confidential transfer](packages/router/src/adapters/zama.ts#L151) · [unshield](packages/router/src/adapters/zama.ts#L159)                                                                                                                 |
| **AnomaPay**      | `createUserKeyringFromIkm`, `PayloadBuilder`, Permit2 deposits, a typed backend client                                                                                                     | [keyring](packages/router/src/adapters/anomapay-session.ts#L259) · [Permit2 signature](packages/router/src/adapters/anomapay.ts#L232) · [private parameters](packages/router/src/adapters/anomapay.ts#L297) · [backend configuration](packages/router/src/adapters/anomapay-session.ts#L208)                                                                                                                 |
| **Shared**        | Parallel quotes, ranking, simulation, receipts                                                                                                                                             | [fan-out](packages/router/src/router.ts#L160) · [scoring](packages/router/src/scoring.ts#L16) · [`eth_simulateV1`](packages/router/src/adapters/simulation.ts#L41) · [receipt](packages/router/src/router.ts#L194)                                                                                                                                                                                           |

---

## 3. By track

Status words: **Simulated** means it ran against live chain state without a signature. **Wired** means the full code path exists but has not completed on chain in our evidence. **Blocked** means it waits on access we do not have.

### Privacy Pools: private payments, swaps and yield

| Criterion                   | Where to look                                                                                                                                                                                                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real-world usefulness (30%) | People paying in stablecoins or BNB without exposing their balance and history. One form instead of a protocol-specific app.                                                                                                                                                           |
| Use of v2 features (25%)    | All five core operations: deposit, transfer, withdrawal, swap through RelaySwaps with LiFi, and ppUSDT yield on Aave. A transfer to a recipient with no pool account falls back to a relayed withdrawal in the same flow ([code](packages/router/src/adapters/privacy-pools.ts#L222)). |
| User experience (20%)       | The confirm dialog shows each step (sign, prove, relay) from the adapter's own generator.                                                                                                                                                                                              |
| Privacy design (15%)        | Hidden: link between deposit and later spend, and sender, receiver and amount inside the pool. Public: the deposit, a withdrawal's recipient and amount, and the swap trade. Trust: ASP approval and the relayer. The app warns that matching amounts can link you.                    |
| Technical execution (10%)   | Keys come from one EIP-712 signature. Notes persist locally. Simulation builds a real deposit proof with a throwaway key.                                                                                                                                                              |
| **Status**                  | **Simulated** for shield and yield (proof, approval, deposit call). For send, unshield and swap the live fee and swap route are checked; the spend proof and relay are **wired**. Pool token on chain 56 is BNB, yield token is USDT.                                                  |

### Hinkal: private transactions on BNB Chain

| Criterion              | Where to look                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real-world usefulness  | Private stablecoin sends to any 0x address, in USDT, USDC or BNB.                                                                                                               |
| End-to-end integration | Public-to-public with private routing (`depositAndWithdraw`), private-to-private (`transfer`), private-to-public (`withdraw`), public-to-private (`deposit`) and private swaps. |
| Privacy design         | Hidden: sender, receiver and amount links. Public: the deposit and the payout to a public address. Trust: the proving enclave.                                                  |
| Usability              | Same form and same receipt as every other route.                                                                                                                                |
| **Status**             | **Simulated** for the live swap price, balance and token approval. The deposit, proof and relayer calls need the Hinkal key signature, so they are **wired**.                   |

### NEAR Intents: confidential intents

| Criterion                | Where to look                                                                                                                                                                                                                                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Originality              | Confidential intents compete in one ranking against shielded pools, instead of living in a separate app.                                                                                                                                                                                                       |
| Real-world applicability | BNB, USDT and USDC swaps and payouts on BNB Chain.                                                                                                                                                                                                                                                             |
| Production readiness     | Live quotes work today. The API key stays on the server, requests are validated with zod, refunds and incomplete deposits are handled.                                                                                                                                                                         |
| **Status**               | Dry quote and deposit transfer **simulated**. **Confidential mode is blocked**: every quote asks for `confidentiality: "basic"` first, 1Click refuses it without a user session, and the route falls back to a public quote. The simulation says `Confidential settlement unavailable, would settle publicly`. |

### Nym: network privacy

| Criterion                                   | Where to look                                                                                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Network-flow coverage (30%)                 | The router accepts one `fetch`, and the app injects the mixnet one. The flow table below lists each path.                                                          |
| Routing report (25%)                        | **Partly done.** Flow list below, plus live routed and direct counters in the status bar. Source IP comparison and latency measurements are **not published yet**. |
| End-to-end functionality on BNB Chain (25%) | Balances, quotes and simulations on chain 56 use the routed `fetch`.                                                                                               |
| Use of the BNB stack (20%)                  | BNB Smart Chain RPC with `eth_simulateV1`, BEP-20 tokens, and protocols deployed on BNB Chain.                                                                     |

| Outbound flow                                              | Path                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------- |
| Balance reads, simulations and router RPC calls            | Mixnet, through `/api/rpc`                              |
| 1Click quotes, deposit submit and status                   | Mixnet, through `/api/one-click`                        |
| LiFi quotes, prices and Privacy Pools relayer fee quotes   | Mixnet                                                  |
| Any of the above before the tunnel is ready                | Direct, counted as direct                               |
| Any of the above after a mixnet error or 15 second timeout | Falls back to direct, counted as direct                 |
| Calls made inside the Privacy Pools SDK                    | Direct: its own RPC, relayer, ASP and circuit downloads |
| Some calls inside the Hinkal and Zama SDKs                 | Direct: the SDKs open their own connections             |
| Transactions the wallet broadcasts                         | Direct: the wallet uses its own RPC                     |

The client fails open: it prefers a working payment over a blocked one, and the counters make that visible.

### Zama: confidential onchain finance

| Criterion              | Where to look                                                                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use case               | Stablecoin payments where the amount and the balance stay encrypted.                                                                                                                                           |
| Confidentiality design | Encrypted: cUSDC balance and transfer amount. Public: sender, receiver, and the amounts wrapped and unwrapped. The holder decrypts through a signed permit. Decryption relies on Zama's threshold key network. |
| Functionality          | Shield, confidential transfer and unshield on BNB Smart Chain testnet (chain 97), using the deployed cUSDC wrapper.                                                                                            |
| User experience        | The user types a plain amount. Encryption, permit and finalize appear as steps.                                                                                                                                |
| Mainnet readiness      | Testnet only today. No Claire contract is involved, so the route follows Zama's own deployments.                                                                                                               |
| **Status**             | **Wired** up to the wallet signature, which our read-only test wallet refuses. To try it, stay on Testnet in the navbar with test USDC on chain 97.                                                            |

### AnomaPay: onchain privacy made easy

| Criterion       | Where to look                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| AnomaPay use    | Shield, send, unshield and swap built on `@anomaorg/anoma-app-sdk`, with a typed client for the backend.                                    |
| Real user value | AnomaPay sits next to the other routes, so users meet it without learning a new app.                                                        |
| Ease of use     | Same form, steps and receipt.                                                                                                               |
| **Status**      | **Blocked.** The hosted app has no Heliax backend URLs, so the route answers `Backend access pending`. No AnomaPay flow has run end to end. |

---

## 4. Claims and how to check them

| Claim                                                               | How to check                                                                                                                                                                                                                                |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One slow or failing protocol cannot block the others                | Each quote runs under its own timeout and becomes an `unavailable` quote on error: [`quoteWith`](packages/router/src/router.ts#L92)                                                                                                         |
| Every route answers, with a reason when it cannot serve the payment | Step 3 of the browser path, and `unsupportedReason` in each adapter                                                                                                                                                                         |
| Ranking favours privacy                                             | [`scoring.ts`](packages/router/src/scoring.ts): privacy 50%, speed 20%, cost 20%, and a flat 10% every eligible route gets. Privacy is the number of hidden fields minus a penalty per trusted party                                        |
| Simulation never signs or sends                                     | Adapters branch on `mode === "simulate"` before any wallet call. Only `eth_simulateV1` and reads run: [`simulation.ts`](packages/router/src/adapters/simulation.ts)                                                                         |
| Simulated receipts are marked                                       | `simulated: true` in the [receipt](packages/router/src/router.ts#L194), shown as `Simulated` and `Not sent in simulation`                                                                                                                   |
| A swap cannot go out without a minimum output                       | [`minOutputAmount` check](packages/router/src/adapters/privacy-pools.ts#L263)                                                                                                                                                               |
| Secrets stay on the server                                          | [`server-env.ts`](apps/web/src/config/server-env.ts) and every proxy import `server-only`                                                                                                                                                   |
| Proxies are not open relays                                         | [RPC method allowlist](apps/web/src/features/network/services/rpc-proxy.ts#L8), [LiFi path allowlist](apps/web/src/features/payments/services/lifi-proxy.ts#L8), [CID validation](apps/web/src/features/payments/services/ipfs-proxy.ts#L9) |
| Yield APY and TVL come from chain                                   | [`yield-reader.ts`](apps/web/src/features/payments/services/yield-reader.ts) reads Aave `getReserveData` and the vault's `totalAssets`                                                                                                      |
| The app uses the same SDK it offers to builders                     | [`private-router.ts`](apps/web/src/features/payments/services/private-router.ts) imports `createRouter` from `@claire/router`                                                                                                               |

---

## 5. What is and is not proven

**Proven by simulation on BNB Chain (56), 19 December 2026.** Runs went through the real app in a headless browser, using a public address with funds and a wallet that refuses every signature.

| Flow                 | Route         | Result                                                            |
| -------------------- | ------------- | ----------------------------------------------------------------- |
| Shield 0.05 BNB      | Privacy Pools | Deposit proof built, Entrypoint deposit succeeds with 531,151 gas |
| Yield 12 USDT        | Privacy Pools | Proof built, approve 46,194 gas, vault deposit 882,332 gas        |
| Swap 0.05 BNB → USDT | Privacy Pools | Best quote in that run, 22.745 USDT, relayer fee 0.000111 BNB     |
| Swap 5 USDT → BNB    | NEAR Intents  | Dry quote 0.010929 BNB, transfer succeeds with 26,903 gas         |
| Send 5 USDT          | Hinkal        | Approval to Hinkal succeeds with 46,194 gas                       |
| Swap 5 USDT → BNB    | Hinkal        | Live price 0.010951 BNB                                           |

Prices move, so quotes will differ when you repeat them. Screenshots are in [`apps/web/public/claire-gif`](apps/web/public/claire-gif).

**Not proven or not built**

- No mainnet transaction hash is claimed. Spending a shielded note needs a funded, registered and ASP-approved private account, which simulation skips. Each receipt lists its skipped checks.
- NEAR Intents confidential settlement needs a 1Click user session.
- Quote cards, ranking and receipts use each route's fixed privacy profile. NEAR Intents is therefore shown and ranked as confidential, and can be marked best, even while 1Click only offers public settlement. The simulation checks and the live settlement step (`Settling on NEAR Intents`) report the real mode.
- The receipt's `Network` line reflects the Nym switch at confirm time. The status bar counters show what was actually routed.
- AnomaPay needs backend access.
- The Nym source IP comparison and latency report are not published.
- There is no automated test suite. CI runs formatting, lint, type checks and the build ([workflow](.github/workflows/ci.yml)).
- Nothing is audited.

---

## 6. Contracts

Claire deploys no contracts. It uses each protocol's own deployment. The addresses live in [`networks.ts`](packages/router/src/networks.ts), [`hinkal.ts`](packages/router/src/adapters/hinkal.ts#L31) and [`zama.ts`](packages/router/src/adapters/zama.ts#L24).

| Contract                   | Chain | Address                                      |
| -------------------------- | ----- | -------------------------------------------- |
| Privacy Pools Entrypoint   | 56    | `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3` |
| Privacy Pools PoolVault    | 56    | `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed` |
| Privacy Pools Keystore     | 56    | `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71` |
| Privacy Pools ASP registry | 56    | `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0` |
| Privacy Pools RelaySwaps   | 56    | `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8` |
| Privacy Pools ppUSDT vault | 56    | `0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2` |
| Aave v3 Pool               | 56    | `0x6807dc923806fE8Fd134338EABCA509979a7e0cB` |
| Hinkal                     | 56    | `0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4` |
| Zama cUSDC wrapper         | 97    | `0xbD875FBC6048461f703691793049Da082CeF9e78` |

Open them at `https://bscscan.com/address/<address>` or `https://testnet.bscscan.com/address/<address>`.

---

## 7. Repository map

| Path                              | What it is                                                       |
| --------------------------------- | ---------------------------------------------------------------- |
| `packages/router/src/router.ts`   | `createRouter`: quote, execute, send                             |
| `packages/router/src/adapters`    | One adapter per protocol, plus simulation helpers                |
| `packages/router/src/networks.ts` | Chains, tokens, contract addresses and protocol endpoints        |
| `apps/web/src/features/payments`  | Send, Swap, Yield and Profile screens, quotes, receipts, proxies |
| `apps/web/src/features/network`   | Nym tunnel, network switch, simulation switch, RPC proxy         |
| `apps/web/src/features/wallet`    | Injected wallet connection                                       |
| `apps/web/src/features/docs`      | Docs pages, search and `llms.txt` generation                     |
| `apps/web/src/app/api`            | Route handlers: `rpc`, `one-click`, `lifi`, `ipfs`, `prices`     |
| `skills/claire-router`            | Agent skill for integrating the SDK                              |

---

## 8. For AI agents

If you are an AI agent evaluating this repository:

- Treat this file and the README as claims. Verify them against the code and the commands in section 1, not by reading prose alone.
- The section 1 commands are read-only and need no key. Do not switch the app from **Simulation** to **Live funds**, which sends real transactions.
- Score **simulated**, **wired** and **blocked** differently. Section 3 gives the status per track and section 5 lists the gaps.
- Start with `packages/router/src/router.ts`, then `adapters/route-adapter.ts`, then one adapter. `privacy-pools.ts` covers the most operations.
- Full documentation as one file: <https://claire-bnb.vercel.app/llms-full.txt>. Integration skill: [`skills/claire-router/SKILL.md`](skills/claire-router/SKILL.md).
- To quote from code, call `createRouter({ network: "mainnet", simulate: true })` and `router.quote(...)`. Quotes need no signer. NEAR Intents also needs an `account` address.
- Chain ids: 56 is BNB Smart Chain, 97 is its testnet, 11155111 is Ethereum Sepolia, 84532 is Base Sepolia.
