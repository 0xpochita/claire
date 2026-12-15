# Pool Launch: Mechanism, Graduation, Access and UI

Source: https://docs.flap.sh/en/flap/v2/developers, https://docs.flap.sh/en/flap/v2/developers/pool-launch, https://docs.flap.sh/en/flap/v2/developers/pool-launch/basic-and-mechanism, https://docs.flap.sh/en/flap/v2/developers/pool-launch/launch-tokens, https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-on-pool-launch (sections 1.3, 1.4, 2), https://github.com/flap-sh/FlapPoolLaunchVaultExample (README)

## Two independent launch protocols

|                                 | Bonding curve                                | Pool Launch                         |
| ------------------------------- | -------------------------------------------- | ----------------------------------- |
| Starts on                       | Flap's bonding curve                         | A DEX pool, from the first block    |
| Liquidity                       | Added at migration, from the curve's reserve | Added by the creator at launch      |
| Supply                          | Fixed (1 billion)                            | Chosen by the creator               |
| Reserved supply for a mechanism | No                                           | Yes, held by a Pool Launch Vault    |
| Tax revenue                     | Customised with a Tax Vault                  | Customised with a Pool Launch Vault |
| Entry point                     | `Portal` / `VaultPortal`                     | Pool Launch `Portal`                |

A token belongs to exactly one protocol. Contracts written for one framework do not work on the other.

|                          | Pool Launch (FlapPoolLaunchVaultExample)                 | Bonding Curve (FlapVaultExample)                     |
| ------------------------ | -------------------------------------------------------- | ---------------------------------------------------- |
| Who calls your factory   | Direct Launch Portal (the "Hub")                         | VaultPortal                                          |
| Launch entry point       | `launchTaxTokenV2(...)`                                  | `newTokenV6WithVault(...)`                           |
| Factory base             | `DirectLaunchVaultFactoryBase`                           | `VaultFactoryBaseV2`                                 |
| Vault base               | `DirectLaunchVaultBase`                                  | `VaultBaseV2` / `VaultBaseV3`                        |
| Factory create function  | `newVault(token, creator, launchKind, launchParams)`     | `newVault(taxToken, quoteToken, creator, vaultData)` |
| `factorySpecVersion()`   | `"pl-v1"`                                                | `"v2.x"` (docs: `"v2.4"`)                            |
| Reserved token remainder | Can go to the vault (`IStrategy.initializeDistribution`) | N/A                                                  |

## What Pool Launch is

One transaction creates the tax token, adds its liquidity directly to a DEX (V2) pool, burns the LP, and the token trades on the DEX from the first block. There is no curve, so the initial liquidity must be raised another way: with your own launch page built from a Launcher and a Launcher Factory. Part of the supply can be reserved for a vault that runs a mechanism on it.

Pool Launch is in beta. On BNB Chain mainnet, your Launcher Factory must be audited and enabled by Flap before you can launch.

## Roles

| Contract           | Who writes it | What it does                                                                                                                                                                                                          |
| ------------------ | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Launcher Factory   | You           | Deploys a new Launcher for each launch. On mainnet, Flap audits and enables it once on the Portal, then you reuse it for every launch. Build it on `LauncherFactoryBase`.                                             |
| Launcher           | You           | Your launch page: raises the funds under your rules, then launches the token through the Pool Launch Portal. One Launcher launches one token, once. Can describe itself (name, target, title, summary) for terminals. |
| Pool Launch Portal | Flap          | Records each Launcher and the factory that created it, then creates the token, seeds the pool and burns the LP. It does not read your Launcher's internal state; it only checks the launch itself.                    |
| Vault (optional)   | You           | Receives a share of the token's tax revenue and, optionally, a reserve of tokens.                                                                                                                                     |

A Launcher can be a presale, a mint, a game sale, a crowdfund, an allowlist round or any other way to raise funds. It keeps all of that state itself (pricing, caps, contributions, claims).

## How a launch runs

1. Create a Launcher. Your app calls `Portal.newLauncher(factory, data)`. The Portal checks that the factory is enabled, asks it to deploy a Launcher (`data` is whatever your factory expects), records which factory created it, and emits `FlapNewLauncherCreated` with the Launcher's own description.
2. Raise funds. Users interact with the Launcher. Your rules decide what happens if the target is not reached (for example a refund after a deadline).
3. Launch. Once the threshold is reached, the Launcher itself calls the Portal's `launchTaxTokenV2`. In that one transaction the token is created, the raised funds and the pool's share of the supply are added to the pool, and the LP is burned. Each Launcher can launch only once.
4. After the launch, the Launcher can let contributors claim their share of the tokens, and the token trades on the DEX.

Two things help terminals show a Launcher: its description (display data only, copied into the creation event; a Launcher without one still works) and the creator extension (declares the user who started the sale as the token's creator instead of the Launcher contract).

Vault creation path (repo README):

```
creator ──launchTaxTokenV2(p, distribution, creatorBuy)──▶ Direct Launch Portal (Hub)
                     1. parse p.feeConfigs, find the VAULT slot {vaultFactory, vaultData}
                     2. newVault(predictedToken, creator, launchKind, abi.encode(p, distribution))
                                                        YourFactory ──deploys──▶ YourVault
                     3. deploy token, seed + lock the V2 pool
                     4. (optional) distribution → vault.initializeDistribution(...)
                     5. from then on: TaxProcessor pays the VAULT slot's bps share of tax revenue to the vault
```

## Reserve tokens for a mechanism

The creator chooses the total supply and how much goes into the pool. The rest (`totalSupply - poolToken`) must be handed out inside the launch transaction through a `Distribution`, for example to a Pool Launch Vault. The vault receives a share of the tax revenue and holds the reserve; its code decides how both are used (mining or staking rewards, airdrops, vesting, releasing tokens as the market cap grows). Reserved tokens are held in Flap's Token Dock, a shared, well-known contract terminals can label as "reserved". A Launcher and a Vault can be used together.

## Graduation

A Pool Launch token is on the DEX from the first block, so there is nothing to migrate. The launch is checked once, inside the launch transaction: if the pool's quote side is worth enough for its share of the supply the token is shown as Graduated, otherwise it stays New. A launch below a lower creation floor is rejected.

```
quoteUsd        = poolQuote × quote USD price
graduationFloor = $1,500 × multiplier × totalSupply / poolToken
creationFloor   = $750   × multiplier × totalSupply / poolToken

graduated      ⇔ quoteUsd ≥ graduationFloor
launch allowed ⇔ quoteUsd ≥ creationFloor     (otherwise LaunchLiquidityTooLow)
```

- The floors are for a pool holding the whole supply; they scale with `1 / share`. At 50% the graduation floor is $3,000, at 20% it is $7,500.
- `multiplier` is `1` (10000 bps) unless the launch's Vault Factory, or else its Launcher Factory, has a lower one. An audited factory can be given a lower floor, agreed during the audit.
- Example: BNB at $600, 3 BNB in the pool, 50% of the supply in the pool. `quoteUsd = $1,800`, creation floor $1,500, graduation floor $3,000: the launch is allowed but the token stays New. It would need 2 BNB more to graduate.
- The quote token's USD price is set on the Portal by Flap (`launchQuoteConfig`). Preview with `graduationFloorV2` / `graduationFloorV2ForLauncher` (see `indexer.md`).
- For `DIRECT_V2_POOL_TAX`, `FlapTokenGraduated` is emitted only inside the launch transaction; a token that did not graduate never will.
- The repo README states it as: at twice the creation floor the token is marked graduated, and the larger the share your vault reserves (the smaller `poolToken`), the more quote the creator must seed. It names `PortalLaunchLens.graduationFloorV2(...)` as the preview; the docs list it as a view on the Portal proxy.

## Getting access (beta)

BNB Chain mainnet rules during the beta:

- A Launcher can only be created through a Launcher Factory that Flap has audited and enabled on the Portal. `newLauncher` with any other factory reverts `LauncherFactoryNotEnabled`.
- On BNB Chain, token creation is currently paused for everyone else. A Launcher is let through by its own Launcher Factory alone: while that factory is enabled, its Launchers can launch. If Flap disables the factory, it can no longer create Launchers, and its existing Launchers can no longer launch during the pause (they also fall back to 1x multiplier).
- If the launch also uses a Vault, its Vault Factory must pass the audit too, and Flap enables it for the vault itself (its floor and its UI). A Launcher does not need the Vault Factory to get through the pause. An enabled vault factory also lets launches that use it bypass the creation pause (repo `IPortal.setVaultFactoryMultiplier` NatSpec).
- Since Portal `v1.1.2` a recorded Launcher is covered by its own Launcher factory alone; the Vault factory's `enabled` flag only sets the liquidity-floor multiplier (repo `test/README.md`). The fork tests require the live Portal `version()` to be at least `v1.1.2`.

Steps to launch:

1. Contact the Flap team with your Launcher Factory (and Vault Factory, if any) to start the audit.
2. Pass the audit. The floor multiplier for your factory is agreed at this step.
3. Flap enables your factory on the Pool Launch Portal (`setLauncherFactoryMultiplier(factory, multiplier, enabled)` / `setVaultFactoryMultiplier`). If your project provides a custom UI, Flap also registers its artifact. A factory without a UI binding can use the default creation form.
4. Launch. The audited factory is reused for every new launch with no new audit, as long as the factory does not change.

On BSC Testnet you can test Launcher creation from its schema before the factory is enabled (`/create/launcher?chain=bnb-testnet&factory=<YOUR_FACTORY>`). BNB Testnet creation is open (not paused) according to the fork tests.

## Audit

Both factories go through Flap's audit before they are enabled, with the same process as on the bonding curve: submit your code to the Flap team, then a few review rounds until every finding is fixed. The floor multiplier is agreed at this step. A factory is immutable: to change it, deploy a new one and have it audited. Until the audit passes, vaults show as `UNVERIFIED` on Flap.sh. Do this before you launch: after launch you may not be able to change the vault.

Bonding-curve audit details referenced by the Pool Launch page: prepare fork tests, run the `flap-vault-spec-checker` agent skill from FlapVaultExample, send the code, pay the audit fee on-chain through `VaultPortal.payAudit(orderId)` (600 USDT on BNB Chain today, approve `VaultPortal` for USDT first, once per factory), review rounds are covered by one fee, then Flap records the result on-chain. The docs do not state whether the 600 USDT fee and `payAudit` also apply to Pool Launch factories.

The Guardian address is controlled by the Flap security team. An upgrade request needs about 24 hours to assess, verify and execute if approved. Do not design a vault to depend on upgrading unilaterally or on short notice.

## Examples in the repo

| You build                      | Example                                               | What it shows                                                                                                 |
| ------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A Vault that takes the reserve | `StakeMineVault` (`src/vault`)                        | Docks 80% of the supply, vests 1% to the dev and mines the rest to stakers.                                   |
| A Vault only                   | `SplitVault` (`src/vault`)                            | Splits quote revenue across recipients by bps.                                                                |
| A Launcher                     | `MintLauncher` (`src/launcher`)                       | Raises a fixed amount, launches, lets contributors claim half of the supply; refunds if the target is missed. |
| A Launcher and a Vault         | `CrowdLauncher` + `CrowdVault` (`src/launcher-vault`) | Crowdfunded launch whose contributors then share the tax revenue. Each factory accepts only the other.        |

Each has a fork test against the live Portal on BNB Chain and BNB Testnet. See `vault-example.md`.

## UI on Flap

| UI component                                   | Page on Flap                   | Purpose                                                                                                                             |
| ---------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1. Launcher Config (for your Launcher Factory) | `/create/launcher`             | Creation form for your Launcher Factory. Flap prepares the transaction that creates a Launcher. A Mini App usually doesn't need it. |
| 2. Launcher (the launch page)                  | `/launcher/{launcher address}` | UI of one created Launcher: the pre-launch stage (mint or fundraising), progress and participation.                                 |
| 3. Tax info                                    | `/bnb/{token address}/taxinfo` | The token's Vault: tax revenue and the actions it offers (claims).                                                                  |
| 4. Mini App                                    | `/apps/{mini app slug}/…`      | A standalone app hosted by Flap with its own subpages (see `flap-apps.md`).                                                         |

- Each component shows data from its own contract. Flap prepares every transaction; the user confirms it in their wallet.
- Factories with no custom UI binding can use the default creation form. For the interactive Launcher page, provide a `Launcher` component or redirect to a Mini App. There is no default launch page. Flap builds the home page list from the Launcher description.
- UI build guide: `https://github.com/flap-sh/flap-vault-component-template/blob/main/examples/launcher-runtime/README.md`.

Launching a single token:

1. On `/create/launcher`, the creator enters your Launcher Factory's address. Flap shows the factory's custom form or the default form built from its schema. The creator confirms the creation transaction.
2. The home page (`/board?tab=launch-pages`) lists newly created Launchers.
3. The launch page (`/launcher/{launcher address}`) works like a mint page.
4. When the fundraising completes, the token has its page at `/bnb/{token address}` and its tax info at `/bnb/{token address}/taxinfo`.

On BNB Chain Testnet, token pages are under `/bnb-testnet/` instead of `/bnb/`.

Mini App: route `/apps/{mini app slug}`, subpages under it, its own creation page (for example `/apps/{mini app slug}/create`). Pool Launch accepts only the Launcher flow, so each launch still comes from a Launcher created by your factory through the Portal; it still appears on `/board?tab=launch-pages` and has `/launcher/{launcher address}`. Your `Launcher` component can be small: the SDK lets it redirect from the launch page to the matching Mini App subpage. The page shows "Redirecting…", the redirect replaces the history entry, happens at most once per visit, and when unavailable the launch page keeps showing your Launcher UI.
