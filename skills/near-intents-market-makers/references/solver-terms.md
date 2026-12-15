# Solver Terms of Use: Key Obligations

Source: https://docs.near-intents.org/integration/market-makers/solver-terms-of-use.md

Summary of the operationally relevant clauses of the NEAR Intents Solver Terms of Use (Intents Technology Ltd., BVI; last updated 7 October 2026). This is not legal advice and not a substitute for the full text; section numbers refer to the original.

## Acceptance and role

- Terms apply from the earliest of: registering, completing KYC/KYB, accepting, connecting to the Solver Bus, using an API key, or submitting any Quote, fill, or Settlement.
- The service is technical connectivity only. Intents Technology is never your counterparty, provides no liquidity or credit, does not choose winning solvers, and guarantees no flow, wins, ranking, or profit (6.2, 6.6, 6.7).
- You act as principal for your own liquidity (Role and Status, 13.2).
- Using 1Click or a frontend in another capacity is governed by separate terms.

## Access (Section 2)

- API keys: keep secure, never share, you are liable for all activity, report compromise promptly (2.1).
- Register in the Solver Portal (https://partners.near-intents.org) and keep onboarding info current (2.2).
- Current, verifiable KYC (principals) and KYB (solver) are conditions for API key issuance, quoting, filling, and Settlement; lapses allow immediate suspension (2.3).
- Adopt API, endpoint, and parameter changes within a reasonable period; outdated versions can be cut off (2.5).
- Rate and message limits may be set and enforced at any time (2.8).

## Operational obligations (Section 4)

- No reselling, proxying, or exposing the Solver Services to third parties; no use to build competing products; no reverse engineering (3.1, 4.1).
- Use pending intents and quote data only to produce, honour, and settle your own Quotes (4.1.5, 5.3).
- Settle only from Solver Wallets you control; no mixers, tumblers, or proxy wallets (4.1.6).
- Run ongoing KYT/AML/CTF on counterparties, wallets, and flow; reject non-compliant flow; answer lawful requests within 5 business days (4.3).
- Notify Intents Technology within 24 hours of any security incident affecting access or Settlement (4.4, 7.5).
- Maintain continuity, recovery, key-management, access-control, and monitoring controls (4.5).
- Keep books, logs, wallet, settlement, compliance, and incident records for at least 7 years (4.6).
- No delegation or sub-solver access without prior written consent (4.7).
- Notify immediately of material changes in ownership, control, jurisdiction, sanctions status, licensing, or insolvency (4.8).
- Do not claim to be "the official solver" or endorsed/partnered, and do not describe Intents Technology as a broker, exchange, market-maker, custodian, or counterparty (3.5, 4.9).

## Market conduct (Section 5)

- Every Quote must be good-faith, backed by available or sourceable liquidity, and one you intend and can settle (5.1).
- Prohibited: wash/self/matched trading (including filling your own or affiliated intents), spoofing, quote-stuffing, layering, phantom liquidity, collusion, front-running, sandwiching, back-running, MEV extraction on intent flow, and manipulation of reference prices or oracles (5.2).
- Applies equally to confidential intents on the NEAR Private Shard (5.2).
- Order-flow data and solver logic are Confidential Information; no resale, sharing, or model training from flow (5.3, 15.4).

## Quoting and settlement (Section 6)

- Quotes are indicative and non-binding at the quoting stage (6.1), but become a **Firm Quote** on selection (6.3).
- If selected, fill and settle at quoted terms within response and settlement windows. Only excuses: outside the published tolerance band, or a bona fide chain-level settlement failure (6.3).
- **No fading, hold windows, re-quotes, last look, or asymmetric rejection.** Inventory, market moves, stale pricing, latency, internal limits, manual review, and delayed screening are not valid excuses (6.4).
- Fade or settlement default: material breach, and you indemnify Intents Technology's resulting costs (6.5).
- Settlement is final on-chain; nothing is reversed or retried for you (6.8).
- Quote Improvement (fill better for the user than the indicative quote) does not accrue to the solver (6.9).
- Performance Standards (settlement/honour rates, max fade/error rates, latency, price deviation, tolerance band) may be set and enforced by automated deprioritisation, deselection, or suspension (6.10).
- Affiliated solvers may exist and may get early feature access, but no advance sight of other quotes or preferential routing (6.11).
- Open intents (price-conditional or deferred): obligation attaches at selection, assessed against the terms quoted then; manage your own exposure on outstanding quotes (6.12).

## Liquidity and custody (Section 7)

- Provide and maintain your own liquidity in the Verifier, sufficient to honour what you quote (6.10, 7.1).
- Self-custody of keys and wallets; all market, inventory, hedging, settlement, and gas risk is yours (7.2-7.4).
- Collateral or a performance bond may be required later; none is required as of the effective date unless stated in docs, the Portal, or a Commercial Agreement (7.6).
- Verifier governance roles can change fees, pause/upgrade contracts, or affect balances without individual notice (7.7).
- Bridged liquidity (including the PoA Bridge) in transit is unavailable for Settlement; bridge delays do not excuse quoting obligations (7.8).

## Fees (Section 9)

- You keep only the spread on fills, net of protocol fee and your own costs (9.2).
- The protocol fee is deducted at the Verifier, may vary per transaction, and may change without notice (9.3).
- A metered Solver Access Fee may be charged; it may be zero (9.4).
- You bear gas, bridge, confidential-intents, and withdrawal fees (9.10). Do not manipulate fee calculations (9.9).

## Sanctions and special assets

- No Restricted Persons or Restricted Jurisdictions; no VPNs or proxies to evade restrictions; do not fill intents you know or screening indicates come from restricted sources (11).
- Confidential intents carry no anonymity guarantee and remain subject to screening; Intents Technology retains access to transaction data and may disclose it for legal, compliance, and security purposes (10.1).
- Assets may be opt-in only, and additional restrictions must be implemented within the notice period or 5 business days (10.6).
- Transactions or your liquidity may be blocked or restricted by compliance controls; a block applied by Intents Technology is not counted as your Fade (12.5).

## Liability, termination, law

- Services are "as is", no SLA (14). Intents Technology's aggregate liability is capped at the greater of USD 1,000 and fees paid in the prior 12 months (17.2). You indemnify broadly (18).
- Access can be suspended or terminated at any time, immediately for prohibited conduct, fades, Performance Standard failures, sanctions risk, or KYC/KYB lapse (19.3, 19.4).
- BVI law; BVIIAC arbitration; 30-day informal resolution first; class-action waiver; 12-month limitation period (20).
- Notices to Intents Technology: designated Portal channel, or legal@near.com (22.4). Terms may change on notice; continued use is acceptance (22.13).
