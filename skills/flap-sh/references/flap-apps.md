# Flap Apps (Mini Apps, Draft Spec)

Source: https://docs.flap.sh/en/flap/v2/developers/flap-apps, https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-on-pool-launch (section 2.3)

Read this when a Pool Launch project needs more than one launch page (for example its own launchpad built on Pool Launch). The page is a draft: boundaries are open, submissions are reviewed case by case, and details may change before the final release.

## What a Flap App is

- An app whose UI and backend are both hosted by Flap, published at `https://flap.sh/apps/{slug}`. It does not need a token, a Vault or a factory.
- Backed by any smart contract (a Vault, a game contract, a tool's helper contract, a launchpad contract).
- Audited: the contract must pass an audit by one of Flap's partner security companies.

|                  | Vault + Vault UI                                      | Flap App                                                      |
| ---------------- | ----------------------------------------------------- | ------------------------------------------------------------- |
| Requires a token | Yes                                                   | No                                                            |
| Contract         | Must implement the Vault spec                         | Any contract (a Vault is allowed)                             |
| Audit            | Optional; required for the low-risk badge             | Required                                                      |
| UI hosting       | Flap-hosted on the token's Vault panel                | Flap-hosted at `flap.sh/apps/{slug}`                          |
| UI identity      | Bound to a factory / Vault / token (`match.bindings`) | Stable artifact ID + immutable slug; no bindings              |
| Backend          | Flap shared infrastructure                            | Flap shared infrastructure, including the Flap Shared Indexer |
| Product entry    | The token's page                                      | The Flap Apps catalog                                         |

Roadmap: 1. Vaults + Vault UI (Live); 2. Flap App v2 developer preview (Developer preview); 3. Flap Shared Indexer (Beta: BNB Chain Testnet, then BNB Chain Mainnet, then Robinhood Chain); 4. Flap Apps launch (Coming); 5. More shared infrastructure (Ongoing).

## Architecture

All business state and every rule that moves funds live in your contract. Flap hosts the UI (reviewed and built by the Flap Workbench), the Flap Shared Indexer (indexes and serves your contract's events) and other shared infrastructure (Trigger Service, AI Oracle, X General Verifier, FlapVaultEx). The UI reads, simulates and writes through the Flap SDK.

| If you need to                                           | Use                       |
| -------------------------------------------------------- | ------------------------- |
| Query lists, rankings, histories of your contract's data | Flap Shared Indexer (FSI) |
| Schedule a delayed or MEV-protected callback             | Flap Trigger Service      |
| Get a verifiable LLM/AI decision on-chain                | Flap AI Oracle            |
| Verify that an X account posted a given text             | X General Verifier        |
| Swap any token into another without writing DEX routing  | FlapVaultEx               |
| Generate AI video on-chain                               | Flap Video Generator      |

Contract guidance: put everything that matters on-chain (off-chain data, including FSI, is a display cache, never a settlement source); prefer Flap's shared infrastructure over your own servers; emit FSI events for anything the UI lists, sorts or pages through.

## UI

Built with `https://github.com/flap-sh/flap-vault-component-template` in its standalone Flap App v2 mode (developer preview on the `feat/mini-app-v2` branch; quickstart `docs/mini-app-v2-quickstart.md`, walkthrough `docs/from-zero-mini-app.md`).

- A controlled React component under `src/vaults/{slug}/` (`Component.tsx`, `manifest.json`, `VaultABI.ts`, `i18n.json`). No direct wallet provider access, no undeclared endpoints, no hidden transaction targets.
- Manifest declares the standalone model and an immutable `slug`:

```json
{
  "schemaVersion": 2,
  "mode": "mini-app",
  "appModel": "standalone",
  "slug": "my-app",
  "artifactId": "vaultui_my-app_01ARZ3NDEKTSV4RRFFQ69G5FAV",
  "name": "My App",
  "displayTitle": { "en": "My App", "zh": "我的应用" },
  "match": { "bindings": [] },
  "i18n": ["en", "zh"]
}
```

- Wallet permissions: declare `walletChains` and `walletContracts` (contracts and function signatures), with bounded native value and ERC-20 approval caps. Dynamic per-token targets go through on-chain resolvers. The host refuses any transaction outside the declared policy.
- One SDK, host-owned wallet: `useFlapSdk({ chainId })` for reads, simulations, writes and receipts. Apps never implement their own wallet connection.
- `yarn app:scaffold` → `yarn app:check` → `yarn app:e2e` → `yarn app:package` → `yarn app:verify-package`, then submit the ZIP to the Flap App Workbench. No on-chain registration is required for the UI.
- The earlier token-bound Flap App mode (bound to an `8888` token) is deprecated for new development.

## Steps

1. Talk to the Flap team early.
2. Write the contract; integrate Flap's shared infrastructure.
3. Emit FSI events for every list, ranking or history (absolute values for A/B, append-only records for L/G).
4. Test with integration tests, and on BNB Chain Testnet or Robinhood Testnet (`https://testnet.flap.sh`).
5. Get audited by a partner security company.
6. Build the UI in Flap App v2 mode; pass `app:check` and `app:e2e`.
7. Submit the `yarn app:package` ZIP with slug, display titles, feature summary, endpoint declarations and contract upgrade-authority notes.
8. Flap publishes at `https://flap.sh/apps/{slug}`.

## Mini App with Pool Launch

- Route `/apps/{mini app slug}`, subpages `/apps/{mini app slug}/subpage1`, ...; creation on its own page (for example `/apps/{mini app slug}/create`), so no Launcher Config component is usually needed.
- Each launch still comes from a Launcher created by your Launcher Factory through the Portal. It still appears on `/board?tab=launch-pages` and has `/launcher/{launcher address}`.
- Provide a small `Launcher` component that redirects from the launch page to the matching Mini App subpage via the SDK ("Redirecting…", replaces history, at most once per visit, falls back to your Launcher UI).

## Open questions in the draft

Scope; whether Flap App contracts must use the Guardian-held beacon pattern; audit process and cost for non-Vault contracts; FSI `trusted` scope; FSI `data` type (`string` vs `bytes`), historical queries and quotas; real-time WebSocket push.
