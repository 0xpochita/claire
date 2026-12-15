# Security and Compliance

Source: https://docs.near-intents.org/security-compliance/proactive-intents-security.md, https://docs.near-intents.org/security-compliance/shield-incident-api.md, https://docs.near-intents.org/security-compliance/risk-and-compliance.md, https://docs.near-intents.org/security-compliance/security.md, https://docs.near-intents.org/security-compliance/treasury-addresses.md, https://docs.near-intents.org/security-compliance/withdrawals-to-exchanges.md, https://docs.near-intents.org/security-compliance/terms-of-service.md

## SHIELD

Security policy layer behind NEAR Intents and the 1Click stack. Integrated services evaluate requests against incident state and security posture before continuing. Scoped response instead of a global stop switch.

Status:

| Live today                                                                                                                                                                                                                 | Rolling out                                                                            | Vision                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Incident submission/resolution, scoped permissions, security modes, quote-time evaluation decisions (allow, delay) for integrated consumers; 1Click quote-time checks including scoped delay; public incident descriptions | Broader runtime adoption across request paths; Bridge; suspicious flow-of-funds checks | Solver pool controls; chain-health adapters; multi-surface posture orchestration |

Security modes: `normal` (no friction, default), `paranoid` (delay windows, more scrutiny), `under_attack` (pause affected functionality).

Producer permissions are explicit, scoped (chain, bridge, token, address, security mode) and auditable: pause a destination, flag observation, raise mode, read-only. Scope enforcement is rolling out incrementally, so behaviour may vary by integration path.

Anomaly engine: rule-based and explainable, applied at quote evaluation under thresholds and feature flags. Elevated outcomes can add friction (delay); failures handled defensively.

## Shield Incident API

- Endpoint: `https://shield.chaindefuser.com/incident`
- Console (non-programmatic): `https://partners.near-intents.org/shield/console`
- Token: JWT from `https://partners.near-intents.org/api-keys` requesting `key_type: SHIELD`
- Submitting incidents requires permissions granted by Intents Support.

Headers on all requests:

```http
Authorization: Bearer <PARTNER_TOKEN>
Accept: application/json
```

### GET /incident

```sh
curl -sS "https://shield.chaindefuser.com/incident" \
  -H "Authorization: Bearer $PARTNER_TOKEN" \
  -H "Accept: application/json"
```

No incidents:

```json
{ "status": "operational" }
```

Active incidents:

```json
{
  "status": "incidents",
  "incidents": [
    {
      "scopeType": "chain",
      "scopeValue": "eth",
      "direction": "withdraw",
      "publicDescription": "ETH withdrawals are delayed"
    }
  ]
}
```

Partners with the `status_read` grant receive the full internal record (`id`, `status`, `description`, `createdBy`, `metadata`, timestamps).

### POST /incident

```sh
curl -sS -X POST "https://shield.chaindefuser.com/incident" \
  -H "Authorization: Bearer $PARTNER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "scopeType": "chain",
    "scopeValue": "eth",
    "direction": "withdraw",
    "description": "ETH withdrawals are temporarily unavailable"
  }'
```

Response:

```json
{
  "incident": {
    "id": "<id>",
    "status": "active",
    "scopeType": "chain",
    "scopeValue": "eth",
    "direction": "withdraw",
    "description": "ETH withdrawals are temporarily unavailable",
    "publicDescription": null,
    "createdBy": "partner-id",
    "resolvedBy": null,
    "metadata": null,
    "createdAt": "2026-06-29T08:00:00.000Z",
    "updatedAt": "2026-06-29T08:00:00.000Z",
    "resolvedAt": null
  }
}
```

| Field         | Required | Values                                                                       | Notes                                                                                                                       |
| ------------- | -------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `scopeType`   | Yes      | `chain`, `chain_all`, `intents`, `bridge`, `token_chain`, `token`, `address` | Affected surface                                                                                                            |
| `scopeValue`  | Yes      | Scope-specific string                                                        | `eth` (chain), `poa` (the Bridge; `hot` and `omni` are the other bridge values), `nep141:<contract>` (token), or an address |
| `description` | No       | String                                                                       | Incident context                                                                                                            |

`direction` appears in examples (`withdraw`) but is not in the documented field table; other values are not documented. The partner guide does not cover admin-only incident operations, and no partner endpoint for resolving an incident is documented.

## Audits, bug bounty, AML

- Audit reports: https://drive.google.com/drive/folders/1eNHI_GKsbmMSjeCENRklvtVh8imGSUvy?usp=sharing
- Bug bounty: https://hackenproof.com/programs/near-intents
- AML/CTF portal: https://aml.near-intents.org/
- Law enforcement requests: only via https://app.kodexglobal.com/nearintents/signin

## Compliance screening

Automated screening on integrated quote flows against: NEAR Intents AML Portal (internal database), Binance AML, AMLBot and PureFi, TRM Labs (enhanced screening for non-dry quotes). Coverage varies by flow and integration path. Every deposit into NEAR Intents is screened before it is credited; funds that fail are held apart.

## Treasury addresses

EVM (Arbitrum, Avalanche, ADI, Aurora, Base, Bera, BNB, Ethereum, Gnosis, Optimism, Plasma, Polygon):

| Entity       | Address                                      |
| ------------ | -------------------------------------------- |
| NEAR Intents | `0x2CfF890f0378a11913B6129B2E97417a2c302680` |
| HOT Bridge   | `0x233c5370CCfb3cD7409d9A3fb98ab94dE94Cb4Cd` |

Additional EVM: Monad and XLayer NEAR Intents treasury `0x233c5370ccfb3cd7409d9a3fb98ab94de94cb4cd`.

Bitcoin and forks (NEAR Intents treasury):

| Network | Address                               |
| ------- | ------------------------------------- |
| BTC     | `1C6XJtNXiuXvk4oUAVMkKF57CRpaTrN5Ra`  |
| BCH     | `1LxByjYMdnogW9Nc73srT4NCbS8oPVaXvZ`  |
| DASH    | `XxA9DbXaFpF4GFY8KUNX7eAxhZPsWtcKhc`  |
| DOGE    | `DRmCnxzL9U11EJzLmWkm2ikaZikPFbLuQD`  |
| LTC     | `LQjEMkuiA2pCwFeUPwsu6ktzUubBVLsahX`  |
| ZEC     | `t1Ku2KLyndDPsR32jwnrTMd3yvi9tfFP8ML` |

Omni Bridge change addresses (stable identifiers for BTC/ZEC withdrawals, which do not come from the treasury addresses):

| Network | Address                                      |
| ------- | -------------------------------------------- |
| BTC     | `bc1qp42j7hn3lup7gck6y6eks6x2lmnp800t6gy7sk` |
| ZEC     | `t1KfwsnwJeNRVjQGBDZhwKskpQbih2qx5Ua`        |

Layer 1:

| Network    | NEAR Intents treasury                                                | HOT Bridge treasury                                        |
| ---------- | -------------------------------------------------------------------- | ---------------------------------------------------------- |
| Aleo       | `aleo1kelm7k8786anyygg788ntlgkx4uqkmkpj7k5ugfuqchd8rnf858sun3qcr`    | -                                                          |
| NEAR       | `intents.near`                                                       | -                                                          |
| Solana     | `HWjmoUNYckccg9Qrwi43JTzBcGcM1nbdAtATf9GXmz16`                       | `8sXzdKW2jFj7V5heRwPMcygzNH3JZnmie5ZRuNoTuKQC`             |
| TON        | `UQAfoBd_f0pIvNpUPAkOguUrFWpGWV9TWBeZs_5TXE95_trZ`                   | `EQANEViM3AKQzi6Aj3sEeyqFu8pXqhy9Q9xGoId_0qp3CNVJ`         |
| Stellar    | `GDJ4JZXZELZD737NVFORH4PSSQDWFDZTKW3AIDKHYQG23ZXBPDGGQBJK`           | `CCLWL5NYSV2WJQ3VBU44AMDHEVKEPA45N2QP2LL62O3JVKPGWWAQUVAG` |
| Sui        | `0x00ea18889868519abd2f238966cab9875750bb2859ed3a34debec37781520138` | -                                                          |
| Aptos      | `0xd1a1c1804e91ba85a569c7f018bb7502d2f13d4742d2611953c9c14681af6446` | -                                                          |
| Starknet   | `0x03b79b882cd0310822ebf3fe2be44a828f8939e699f8fd55a69cd70473f69090` | -                                                          |
| Tron       | `TX5XiRXdyz7sdFwF5mnhT1QoGCpbkncpke`                                 | -                                                          |
| XRP Ledger | `r9R8jciZBYGq32DxxQrBPi5ysZm67iQitH`                                 | -                                                          |
| Cardano    | `addr1v8wfpcg4qfhmnzprzysj6j9c53u5j56j8rvhyjp08s53s6g07rfjm`         | -                                                          |

Refill addresses (operational refills):

| Network      | Address                                                              |
| ------------ | -------------------------------------------------------------------- |
| EVM chains   | `0xbb2f33f73ccc2c74e3fb9bb8eb75241ac15337e0`                         |
| Aleo         | `aleo1wnnhcqljnagj8wgacqfyq98v63czc700hlyt24xacu9et07ekspsv5rrg4`    |
| Solana       | `9WL2A89YBr6X47ABKYNzPentWiBA3H8tpaiuf5CaYHx6`                       |
| TON          | `EQDgTfO4pJ8LxznVfC0mHsGl94bQBU4KFcJfliAIHebQU2G4`                   |
| Sui          | `0x1f6cd55584e6d0c19ae34bfc48b1bd9b1b8a166987e34052cfea7f3c795c6d76` |
| Aptos        | `0x107b277f8ac97230f1e53cf3661b3f05a40c5a02d1d2b74fe77826b62b4d1c43` |
| Tron         | `TNzQzT8wDF1GVevMqehVDY51ucxxrNfCap`                                 |
| Cardano      | `addr1v92k8ex6m7yykq6j0psqlrxxeq23220g9x8yeqd4g65qq3shttpln`         |
| Litecoin     | `LVUMGpKvAzC4C8KprqyUDWpk6oPd4rKFV9`                                 |
| Bitcoin Cash | `12WV95gFkfqQ7VQ6dJXYk7TNcxRicq13wx`                                 |
| Starknet     | `0x066a994a555be47297bac7347d3611afa0b8fc58b77bed7d9e7f7459da6ecc7a` |

## Withdrawals to exchanges (BTC / ZEC)

For exchange risk teams and partners whose user's deposit was held after withdrawing from NEAR Intents.

- Account-based chains (EVM, Solana, TON, ...): a withdrawal is a transfer from a listed treasury address.
- Bitcoin and Zcash: held through Omni Bridge with single-use deposit addresses, no vault. A withdrawal typically has several inputs (each another user's single-use deposit address), one output to the recipient, and one change output to the fixed bridge change address.
- An input's risk score reflects that input's depositor, not the withdrawing customer. The customer's own coins are often not among the inputs.
- Input addresses are single use; whitelisting them is useless. Use the change addresses as the stable identifier.
- It is a plain payment, not a CoinJoin or mixer.
- Recognise it: change output goes to `bc1qp42j7hn3lup7gck6y6eks6x2lmnp800t6gy7sk` (BTC) or `t1KfwsnwJeNRVjQGBDZhwKskpQbih2qx5Ua` (ZEC). Deposit addresses can be recalculated from the bridge public key and the depositor's request.

To get attribution, send: the BTC/ZEC transaction hash, your deposit address that received the output, and (if a partner raised the case) the 1Click `correlationId` from the swap status response. A dedicated compliance contact is not yet published; use Telegram `https://t.me/near_intents` or your partnership contact.

## 1ClickSwap API Terms of Use (developer essentials)

Counterparty: Intents Technology Limited (BVI). Last updated Oct 7, 2026. A Commercial Agreement overrides the Terms where they conflict. Using the API or generating a key accepts the Terms.

Developer obligations (4.1):

- Do not expose the API to third parties as a standalone API, proxy, wrapper or gateway.
- Do not build a competing product or benchmark; no reverse engineering.
- Do not cache/store API data more than 24 hours (except static transaction records for user history); do not train ML/AI or pricing models on API data; do not sell API data.
- Run KYC/KYB/AML and sanctions screening of end-users at your own cost.
- Every transaction must carry the verifiable, unmasked public wallet address of the originating end-user; no proxy, mixer or intermediary wallet obfuscation.
- Show clear end-user disclosures; maintain flow-down end-user terms (release of liability, irreversibility, no guarantees, restricted persons/jurisdictions excluded).
- Notify Intents Technology of security incidents within 24 hours; respond to regulatory requests within 5 business days.
- UK end-users: specific financial-promotion disclosure language (4.6).

Acceptable use (5.1): no spam/flooding, no MEV (front-running, sandwich, back-running), no griefing solvers or bridge operators, no circumventing rate limits/fees/security, no illegal use, no sanctions evasion.

Other points:

- KYB may be required at any time; rate limits may be set and enforced (2.7, 2.8).
- Confidential swaps may be limited to approved/whitelisted developers (2.9). Confidentiality does not make activity anonymous; Intents Technology retains transaction data and may disclose it for legal, compliance and security purposes (7.1).
- Special assets (RWAs, fiat on/off ramps, yield, Earn/1ClickEarn, deferred transactions such as limit orders) carry extra disclaimers and require developer-side disclosures (7.2-7.11). Perpetual futures from first-party interfaces are not available through the API (7.12).
- Restricted Persons and Restricted Jurisdictions are excluded; no VPN/proxy circumvention (9.1, 9.2). Developers must be entities or 18+ and act for business purposes (9.3).
- Transactions may be delayed, blocked or assets restricted by compliance controls without notice (10.5).
- No SLA; quotes are indicative and non-binding; no best-execution obligation (12.1, 12.5, 12.6).
- Recovery requests from user/developer error under USD 300 are not considered; above that, discretionary with an indicative 14-day target (12.4).
- Governing law BVI; disputes by BVIIAC arbitration, individual basis, class action waiver, 12-month limitation period (18).
