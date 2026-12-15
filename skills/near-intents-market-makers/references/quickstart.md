# Market Maker Quickstart

Source: https://docs.near-intents.org/integration/market-makers/introduction.md, https://docs.near-intents.org/integration/market-makers/quickstart.md, https://docs.near-intents.org/integration/market-makers/message-bus/introduction.md

## Role

Market makers compete to fulfill user swap intents. They listen for quote requests on the Message Bus, decide whether they can fill, and respond with signed quotes.

1. A quote request is sent to the Message Bus, a WebSocket relay that broadcasts it to all connected solvers.
2. Each solver checks whether it can fill, computes a price, and returns a signed quote.
3. Multiple solvers can answer the same request. The bus collects responses and returns the top quotes to the user application.
4. After the user chooses a quote, the bus matches the user's intent with the selected quote and submits both to the Verifier contract, where the swap settles on-chain.

The protocol can operate without the Message Bus: frontends can use any quoting mechanism to compose and publish signed intents, and market makers can index the NEAR blockchain directly to find intents to fill.

## Requirements

- Partner API key / Partner JWT from https://partners.near-intents.org, with KYC/KYB completed.
- Node.js v20.18+ with npm (for the example solver).
- A NEAR mainnet account.

## 1. Clone the AMM example solver

The AMM Solver prices quotes with a constant-product formula.

```bash
git clone https://github.com/defuse-protocol/near-intents-amm-solver.git
cd near-intents-amm-solver
npm install
cp env/.env.example env/.env.local
```

## 2. Configure `env/.env.local`

```bash
NEAR_ACCOUNT_ID=your-solver.near
NEAR_PRIVATE_KEY=ed25519:your_private_key_here

AMM_TOKEN1_ID=usdt.tether-token.near
AMM_TOKEN2_ID=wrap.near

NEAR_NETWORK_ID=mainnet
TEE_ENABLED=false

MARGIN_PERCENT=0.3

PARTNER_JWT=your_partner_jwt_here
```

| Variable                               | Meaning                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------ |
| `NEAR_ACCOUNT_ID` / `NEAR_PRIVATE_KEY` | Solver account and the key that signs quotes                                         |
| `AMM_TOKEN1_ID` / `AMM_TOKEN2_ID`      | Token pair to market-make (contract ids, prefixed with `nep141:` by the solver)      |
| `NEAR_NETWORK_ID`                      | `mainnet`                                                                            |
| `TEE_ENABLED`                          | TEE mode toggle (see the repo README)                                                |
| `MARGIN_PERCENT`                       | Profit taken from the quoted price; `0.3` = 0.3% = 30 bps                            |
| `PARTNER_JWT`                          | Used automatically for WebSocket auth to `wss://solver-relay-v2.chaindefuser.com/ws` |

Never commit the private key or Partner JWT. `.env.local` is in `.gitignore`.

## 3. Register the signing key on the Verifier

The key that signs quotes must be registered on `intents.near` for your account:

```bash
npx near-cli-rs contract call-function as-transaction intents.near add_public_key \
  json-args '{"public_key":"ed25519:YOUR_PUBLIC_KEY"}' \
  prepaid-gas '100.0 Tgas' attached-deposit '1 yoctoNEAR' \
  sign-as SOLVER_ACCOUNT_ID network-config mainnet sign-with-keychain send
```

`YOUR_PUBLIC_KEY` is the public half of `NEAR_PRIVATE_KEY`; `SOLVER_ACCOUNT_ID` is your NEAR account. Key management in depth: `near-intents-verifier-contract` skill (account abstraction).

## 4. Deposit liquidity

The solver can only fill swaps with token balances inside `intents.near`. Deposit both tokens of each pair (for USDT/wNEAR: `usdt.tether-token.near` and `wrap.near`). near.com (https://near.com/) is a web interface for swapping and depositing. Programmatic deposits: `near-intents-verifier-contract` skill.

## 5. Run

```bash
NODE_ENV=local npm start
```

`NODE_ENV=local` makes the app load `.env.local`. On startup the solver connects to the Message Bus WebSocket, subscribes to quote events, and polls the Verifier for token balances every 15 seconds.

## 6. Verify

```bash
curl http://localhost:3000
```

```json
{ "ready": true }
```

Logs should show the WebSocket connection, incoming quote requests, and quote responses for the configured pair. Requests for other pairs, or ones that exceed reserves, are skipped. No quote requests during low-activity periods is normal.

## Next

- How the code works: `example-solver.md`.
- Private liquidity: `confidential-intents.md`.
- Persist fills and recover missed settlement events: `guaranteed-delivery.md`.
