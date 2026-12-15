# Concepts: how the Agent API works

Source: https://docs.near-intents.org/integration/agent-api/overview.md, https://docs.near-intents.org/integration/agent-api/concepts.md, https://docs.near-intents.org/integration/agent-api/quickstart/introduction.md, OpenAPI `info.description`

The Agent API gives each AI agent its own wallet on NEAR Intents, with spending rules signed by a human owner and a backend API that stays inside them. It is an experimental, mainnet-only beta operated by NEAR Technologies Limited: users may lose all assets used with it or lose access to them. There is no testnet; use a dedicated owner account and small amounts. Before an owner signs `agent_create`, show the Owner Terms, OutLayer's terms and the required risk notice and keep evidence of acceptance; show the notice again before the owner funds the wallet (`preview.summary` ends with it).

## Setup in three steps

1. Get a partner API key in the partner portal (https://partners.near-intents.org/). Backend only, as `NEAR_INTENTS_AGENT_API_KEY`; works for all your agents.
2. The owner signs twice: `agent_create` installs the policy; `grant_issue` gives your backend a grant token.
3. Your backend acts: `swap`, `limit_order`, `transfer`, `withdraw` and others with the key and grant token. The owner does not sign these; the policy checks every one.

## What you can build

| You're building                   | Actions                                                  | Policy rules                                                                          |
| --------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Trading assistant                 | `swap`, `dry: true` quotes                               | `assets`, per-asset `limits`, daily USD `budget`, `schedule`                          |
| Agent that waits for a price      | `limit_order`, previews, cancels                         | `limit_order` in `actions`, `limit_order.max_deviation_bps`, `assets`, daily `budget` |
| Payout or payroll bot             | `transfer`, `withdraw`                                   | `destinations` `only` the payees, `timelock_ms`, monthly `budget`                     |
| Private treasury agent            | `shield`, `swap`, `withdraw` on the confidential balance | `confidential: true`, `owner_approval`                                                |
| Agent acting outside NEAR Intents | `native/near/…`, `native/evm/…`, `native/solana/…`       | `native` with only needed methods                                                     |
| Funding from any chain            | `deposit`                                                | None (only a frozen agent refuses)                                                    |

## The pieces

| Piece           | What it is                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner           | Controls the agent with a NEAR account or a passkey (EVM only where enabled). Only the owner's signature changes rules, issues or revokes grants, freezes, archives or deletes. |
| Agent           | One account: its own wallet on NEAR Intents, its own policy and USD budget. One owner can have many agents.                                                                     |
| Partner API key | Opaque string; identifies your backend and your partner's agents. Never moves funds by itself.                                                                                  |
| Policy          | What is allowed: actions, assets, limits, destinations, budget, timelock, schedule, owner approval, confidential, freeze, native.                                               |
| Grant           | Who may act: a credential the owner signed for, with a label and expiry: token (`ngt_…`), workload identity or key. No permissions of its own.                                  |
| Budget          | USD caps across all assets, shared by every grant                                                                                                                               |
| Timelock        | Delay before every money action; owner can cancel while it waits                                                                                                                |
| Schedule        | Weekly windows when money actions may run                                                                                                                                       |
| Approval        | Optional: every money action waits for the owner's vote                                                                                                                         |
| Freeze          | Emergency stop; refuses every action, deposits included                                                                                                                         |
| Confidential    | The agent's account: its private Confidential Intents balance; all actions run there by default                                                                                 |

Policy decides what; grant decides who. An agent has one policy and many grants (up to 50). Changing a rule never needs new grants; issuing or revoking a grant never changes a rule.

Three credentials, none replaces another: partner API key (`X-API-Key`), grant token (`X-Grant-Token`), owner signature (inside `submit-intent`). Never put the API key or a grant token in a browser, mobile app or AI model prompt.

## Agents

Each agent has one owner, one wallet (its own NEAR Intents account holding a public and a confidential balance), one policy and one USD budget. NEAR owners use their own account; passkey and EVM owners get a derived `0s…` NEAR account (see `owner-signing.md`).

| Agent status | Meaning                                          |
| ------------ | ------------------------------------------------ |
| `PENDING`    | Created; waiting for the owner's first signature |
| `ACTIVE`     | Ready for grants and actions                     |
| `ARCHIVED`   | Hidden by the owner; funds stay; restorable      |
| `DELETED`    | Deleted by the owner                             |
| `ABANDONED`  | Owner never signed                               |

Lifecycle: create (`agent_create`, PENDING) -> owner signs rules (signature 1; API pays gas; ACTIVE once the policy is on-chain and read back) -> owner signs a grant (signature 2) -> backend acts -> owner manages (policy change, freeze/unfreeze, revoke, cancel queued action, archive, delete: one signature each). Owners cannot change their key and lost wallets cannot be recovered.

## Two kinds of requests

Owner intents: `POST /v1/generate-intent` -> wallet signs `intent.payload` unchanged -> `POST /v1/submit-intent` -> `GET /v1/status?correlation_id=…&wait_ms=30000`. Types: `agent_create`, `policy_update`, `agent_freeze`, `agent_unfreeze`, `grant_issue`, `grant_revoke`, `execution_cancel`, `agent_archive`, `agent_restore`, `agent_delete`, `approval_vote` (and `payout_authorize` in the OpenAPI). Correlation ids start with `intent_`.

Agent actions: your backend calls `/v1/agents/{agent_id}/…` directly with a grant: `swap`, `limit-orders`, `withdraw`, `transfer`, `shield`, `recover`, limit-order cancels, `native/…`. Each needs an `Idempotency-Key` (except dry quotes and limit-order cancels) and returns a `correlation_id` starting with `op_`. `deposit` needs no grant.

## The checks every action passes (in order)

1. Grant: live grant for this agent, else `agent_grant_required`.
2. Policy rules: action on, destination allowed, schedule open, else `policy_action_denied`, `policy_destination_denied`, `policy_schedule_denied`.
3. Timelock: waits as `QUEUED`; owner can cancel; schedule re-checked at release.
4. USD budget: room in daily/weekly/monthly caps, decided at dispatch, else `spend_budget_exceeded`.
5. Wallet policy: `per_transaction` (`policy_transaction_limit_exceeded`), window limits and hourly action cap counted by the API at dispatch (`policy_limit_exceeded`, `policy_action_limit_exceeded`), then the wallet re-checks (`policy_denied`). With approval on, waits as `PENDING_APPROVAL`.

Always also: `policy_not_ready` (409) until the latest revision is `APPLIED`; `wallet_frozen` (409) when frozen. Only one money action per wallet at a time (`wallet_busy`). Dry quotes and previews are never refused by account rules or balance; failures come back as `warnings`. Fix the layer named in the error's `layer`.

## Gas

The Agent API pays gas and storage for on-chain owner requests: `agent_create` (registers the wallet, installs the first policy, creates the `0s` account for EVM and passkey owners), wallet-rule `policy_update`, `agent_freeze`/`agent_unfreeze`, and the relayed `delete_wallet_policy` of `agent_delete`. Grants, revokes, cancels, archives and approval votes need no transaction. Agent actions run inside NEAR Intents and need no gas. Temporary sponsor problems: `sponsor_balance_insufficient`, `sponsor_busy` (503); retry the same request.

Cooldown note: the concepts page says policy changes have a per-agent cooldown "5 minutes by default" while the policies, authentication and quotas pages say one change per 10 minutes. Read `cooldowns.policy_change_available_at` rather than assuming either.
