# Chains and Assets

Source: https://docs.near-intents.org/resources/chain-support.md, https://docs.near-intents.org/resources/asset-support.md, https://docs.near-intents.org/integration/verifier-contract/deposits-and-withdrawals/balances.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/making-a-request.md, https://docs.near-intents.org/integration/market-makers/confidential-intents.md, https://docs.near-intents.org/changelog/overview.md

The chain list is continuously expanding. Announcements: Telegram `https://t.me/near_intents`. The authoritative live token list is `GET https://1click.chaindefuser.com/v0/tokens`.

## Supported chains, address formats, signing

### EVM chains

Arbitrum, ADI, Aurora, Base, Bera, BNB Chain, Ethereum, Gnosis, Optimism, Plasma, Polygon, Avalanche, Monad, XLayer, Scroll.

- Address: `0x`-prefixed hex, 42 characters. Example `0x85F17Cf997934a597031b2E18a9aB6ebD4B9f6a4`.
- Signing: ERC-191 (MetaMask, Rabby, Rainbow, WalletConnect). Fully supported.

### Bitcoin and forks

| Chain        | Address types                                                                                                                                                                               | Support                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Bitcoin      | Legacy `1...` (`1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa`), P2SH `3...` (`3J98t1WpEZ73CNmYviecrnyiWrnqRhWNLy`), Bech32 `bc1...` (`bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kygt080`), Taproot `bc1p...` | All address types. Signing BIP-322 (Bitcoin Knots, Bitcoin Core, Sparrow) |
| Dogecoin     | P2PKH/Legacy `D...` (`D9nssC5jR1viPZhWwFvDkjYpJZYJVydN8k`), P2SH `A...` or `9...`                                                                                                           | Fully supported                                                           |
| Zcash        | Transparent `t1` or `t3`                                                                                                                                                                    | Partial: transparent addresses only                                       |
| Bitcoin Cash | Legacy P2PKH `1...`, Legacy P2SH `3...`, CashAddr P2PKH `q...` (`bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a`), CashAddr P2SH `p...`                                             | All address types                                                         |
| Litecoin     | Legacy `L...`, P2SH `M...` or `3...`, Bech32 `ltc1q...`, Taproot `ltc1p...`                                                                                                                 | Fully supported                                                           |
| Dash         | Listed as supported network; no address details given                                                                                                                                       | -                                                                         |

### Other Layer 1 chains

| Chain      | Address format                                                                                                                | Signing standard                                    | Support                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------- |
| Aleo       | 63-char Bech32 with `aleo1` prefix                                                                                            | -                                                   | Full                                                                      |
| Aptos      | `0x` + 64 lowercase hex                                                                                                       | -                                                   | Full                                                                      |
| Cardano    | Shelley Base (with staking key), Enterprise (payment only, e.g. `addr1v8wfpcg4qfhmnzprzysj6j9c53u5j56j8rvhyjp08s53s6g07rfjm`) | -                                                   | Partial                                                                   |
| NEAR       | Named accounts (`alice.near`); implicit accounts, 64-char hex (SHA-256 of public key)                                         | NEP-413 (MyNearWallet, Meteor, Sender, Ledger)      | Full                                                                      |
| Solana     | Base58 Ed25519 public key, typically 44 chars (`BYPsjxa3YuZESQz1dKuBw1QSFCSpecsm8nCQhY5xbU1Z`)                                | Raw Ed25519 (Phantom, Solflare, Slope)              | Full                                                                      |
| Sui        | 32-byte hex (`0xcc64b79a...46a4ce`)                                                                                           | -                                                   | Full                                                                      |
| Stellar    | 56-char base32 (`GBD7QFQVR4QWNEJSHP4VN7RAAUKXTMZ4EJ4EBMCR7CP3HMF7RXEASTD7`)                                                   | SEP-53 (Freighter, Lumens Wallet, SatoshiPay)       | Full                                                                      |
| Starknet   | 251-bit hex starting with `0x`                                                                                                | -                                                   | Full                                                                      |
| TON        | base64 (`EQAWzEKcdnykvXfUNouqdS62tvrp32bCxuKS6eQrS6ISgcLo`)                                                                   | TON Connect 2.0 (Tonkeeper, EverWallet, HOT Wallet) | Full                                                                      |
| Tron       | Base58Check starting with `T` (`TQ1shhBFTN2TwaRXyH1oLyCz3Yvfbzgmbk`)                                                          | TIP-191 (TronLink, Klever, Trust Wallet)            | Full                                                                      |
| XRP Ledger | Classic `r...`; Classic + destination tag; X-Address `X...`                                                                   | -                                                   | Classic addresses with destination tags are NOT supported for 1Click Swap |

The docs page for implicit NEAR accounts shows `ed25519:DcA2MzgpJbrUATQLLceocVckhhAqrkingax4oJ9kZ847` as the example, which is a public key string rather than a 64-char hex account id.

### Chains named elsewhere but not on the chain-support page

- Robinhood Chain: added Sep 18, 2026 through 1Click; chain identifier `hood` for token queries and quotes.
- The swap-limits table also lists Fogo, HyperEVM, Hyperliquid, Movement, Quantus and Robinhood Chain.
- Hyperliquid USDC is listed under token support; USDC sent as `destinationAsset` is credited to the user's Hyperliquid perps balance.
- The Bridge (`poa_bridge`) config also accepts PRL, QTC, Miden and HyperCore (see `bridges.md`).

## Signing standards

| Standard            | Wallets                                            | Status      |
| ------------------- | -------------------------------------------------- | ----------- |
| NEP-413             | MyNearWallet, Meteor, Sender, Ledger-NEAR          | Implemented |
| ERC-191             | MetaMask, Rabby, Rainbow, WalletConnect-compatible | Implemented |
| Raw Ed25519         | Phantom, Solflare, Slope                           | Implemented |
| Passkeys (WebAuthn) | Chrome, Safari, Edge, Firefox, native apps         | Implemented |
| SEP-53              | Freighter, Lumens Wallet, SatoshiPay               | Implemented |
| TIP-191             | TronLink, Klever, Trust Wallet                     | Implemented |
| TON Connect         | Tonkeeper, EverWallet, HOT Wallet                  | Implemented |
| BIP-322             | Sparrow, Bitcoin Knots, Bitcoin Core               | In progress |

Signing details: `near-intents-verifier-contract` skill (Signing Intents).

## Token categories

| Category         | Tokens and standards                                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| EVM chains       | Native tokens (ETH, BNB, MATIC, etc.); ERC-20; automatic token detection                                                    |
| Bitcoin networks | BTC, BCH, DOGE, LTC, ZEC (transparent only)                                                                                 |
| NEAR ecosystem   | NEAR native, NEP-141 fungible tokens, bridged assets                                                                        |
| Other L1         | ADA, ALEO, SOL + SPL, SUI native and wrapped, XLM + issued assets, TON + jettons, TRX + TRC-20, XRP, STRK, Hyperliquid USDC |

## Asset ID format

Inside the Verifier contract `intents.near` all balances are NEP-245 multi-token balances keyed by a token ID prefixed with the token standard:

| Token type             | Prefix    | Example                          |
| ---------------------- | --------- | -------------------------------- |
| Fungible (NEP-141)     | `nep141:` | `nep141:wrap.near`               |
| Non-fungible (NEP-171) | `nep171:` | `nep171:coolnfts.near:rock.near` |
| Multi Token (NEP-245)  | `nep245:` | `nep245:mygame.near:shield.near` |

1Click `assetId` examples:

- NEAR token: `nep141:wrap.near`
- Bridged token: `nep141:eth-0xdac17f958d2ee523a2206206994597c13d831ec7.omft.near`
- Native bridged: `nep141:eth.omft.near` (ETH, 18 decimals), `nep141:btc.omft.near` (BTC, 8 decimals)
- Arbitrum ARB: `nep141:arb-0x912ce59144191c1204e64559fe8253a0e49e6548.omft.near`

Confidential Intents (FAR chain) asset IDs wrap the public ID as IMT tokens, backed 1:1 by tokens in the Treasury account on NEAR:

```
imt:<ACCOUNT_ID>:nep141:<token>
imt:51e8f94d77b5e90dc9852ca6113771e11e8382ce69473a75e313e41665de7cbe:nep141:wrap.near
```

The account ID (`PRIVATE_TREASURY_ACCOUNT_ID` in solver configs) is a production constant.

BNB Chain, Polygon and Avalanche tokens moved from legacy HOT `nep245` IDs to Omni `nep141` IDs on Nov 9, 2026. Replace hardcoded HOT IDs. Existing HOT balances stay put; solvers withdraw the old HOT asset and deposit it back as the Omni asset before quoting.

## Querying tokens

```bash
curl https://1click.chaindefuser.com/v0/tokens
```

Response items:

```json
{
  "assetId": "nep141:eth.omft.near",
  "decimals": 18,
  "blockchain": "eth",
  "symbol": "ETH",
  "price": 1947.28,
  "priceUpdatedAt": "2026-02-27T15:25:30.527Z",
  "contractAddress": null
}
```

Balance of an account inside the Verifier (amounts in smallest unit):

```bash
near contract call-function as-read-only intents.near mt_balance_of \
  json-args '{"account_id": "your-account.near", "token_id": "nep141:wrap.near"}' \
  network-config mainnet now
```

`mt_batch_balance_of` takes `token_ids: string[]` and returns an array of strings.

## Requesting a new chain

Ask in Telegram `@near_intents`. Evaluated on user demand, technical compatibility, liquidity availability, security audits. Priority goes to chains with high volume, strong developer ecosystem, existing market maker liquidity and compatible signing standards.
