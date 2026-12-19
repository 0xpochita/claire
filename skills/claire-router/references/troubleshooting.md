# Troubleshooting

## Unavailable reasons

| Reason                                                  | Route                 | Fix                                                                                                                   |
| ------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `Quote timed out`                                       | any                   | Route missed its timeout (8 s, 20 s for Privacy Pools and Hinkal). Check the RPC and proxies; the mixnet adds latency |
| `Not on this network` / `Not on this chain`             | Privacy Pools         | Use `chain: "bnb"` on mainnet                                                                                         |
| `<token> is not supported`                              | Privacy Pools         | Pool token is BNB; yield uses USDT                                                                                    |
| `Minimum deposit is 0.02 BNB` / `10 USDT`               | Privacy Pools         | Raise the amount                                                                                                      |
| `Not enough approved private balance`                   | Privacy Pools         | Notes are pending ASP approval, or the balance is spread over more than 2 deposits / 5 notes                          |
| `Pick a different output token`                         | Privacy Pools, Hinkal | `outputToken` missing or equal to `token`                                                                             |
| `Mainnet only` / `BNB Chain only`                       | Hinkal, NEAR          | Use `network: "mainnet"` and `chain: "bnb"`                                                                           |
| `Swaps and sends only`                                  | NEAR Intents          | 1Click does not shield, unshield or earn                                                                              |
| `Connect a wallet`                                      | NEAR Intents          | Pass `account`                                                                                                        |
| `Only BNB, USDT and USDC` / `Enter a BNB Chain address` | NEAR Intents          | Token or recipient out of scope                                                                                       |
| `Backend access pending` / `Indexer access pending`     | AnomaPay              | Pass `anomaPay.backendUrl` and `indexerUrl` from Heliax                                                               |
| `AnomaPay supports USDC and USDT`                       | AnomaPay              | Token out of scope                                                                                                    |
| `Recipient is not an AnomaPay Pay Address`              | AnomaPay              | Use a Pay Address or a 0x address                                                                                     |
| `Swaps are not supported` / `Yield is not supported`    | Zama                  | Zama only shields, sends and unshields                                                                                |
| `Zama runs on BSC testnet with USDC`                    | Zama                  | Use `chain: "bnb"` and `token: "USDC"`                                                                                |

## Runtime errors

| Error                                                      | Cause and fix                                                                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `Quote was not issued by this router`                      | The quote was copied or came from another router instance. Pass the original object to the same router                                 |
| `No browser wallet found`                                  | `provider` missing. Pass an EIP-1193 provider before executing                                                                         |
| Privacy Pools hangs or fails discovering notes             | The RPC lacks `eth_getLogs` history. Set `RPC_URL_56` to an archive RPC behind `/api/rpc/56`                                           |
| Circuit artifact fetch blocked by CORS                     | Point `endpoints.ipfs` at the `/api/ipfs` proxy                                                                                        |
| NEAR settles as `Settling on NEAR Intents`                 | Confidential quote refused (401 or 403). Needs `ONE_CLICK_JWT` and a 1Click user session; the router retries confidential after 10 min |
| `NEAR Intents is still settling, check the explorer later` | Settlement took over 30 min. Check the deposit address on the 1Click explorer                                                          |
| `Deposit was below the quoted amount`                      | 1Click refunds to `account`. Re-quote and deposit the exact amount                                                                     |
| `AnomaPay fee is too high for this amount`                 | Backend fee above 10% of the amount. Send more                                                                                         |
| `Amount is below the 6 decimal precision of cUSDC`         | Zama amount rounds to zero after conversion to 6 decimals                                                                              |
| `<label> would revert: …` in simulation                    | `eth_simulateV1` found a revert, usually insufficient balance or allowance                                                             |
| `Insufficient <token>: … available, … needed`              | Simulation balance check failed                                                                                                        |
| Prices are 0 and every cost score is perfect               | Price endpoint failed. Set `endpoints.prices` to a proxy that returns `{ symbol: usd }`                                                |

## Debugging steps

1. Log every quote with `route.id`, `status` and `reason` before filtering.
2. Re-run with `simulate: true` and read `receipt.checks`.
3. Call the proxies directly (`curl -X POST /api/rpc/56 -d '{"jsonrpc":"2.0","id":1,"method":"eth_chainId"}'`) to rule out server issues.
4. Disable the mixnet `fetch` to separate transport problems from route problems.
