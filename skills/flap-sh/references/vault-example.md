# FlapPoolLaunchVaultExample Walkthrough

Source: https://github.com/flap-sh/FlapPoolLaunchVaultExample (commit `29334f6`: README, `foundry.toml`, `remappings.txt`, `.gitmodules`, `.env.example`, `src/**`, `test/**`)

Canonical Pool Launch interfaces and reference implementations of a Vault and a Launcher. This repo is for Pool Launch (Direct Launch) only; bonding-curve vaults use `FlapVaultExample`.

## Toolchain

Foundry project. No `script/` directory: deploy with `forge create`.

```toml
[profile.default]
src = "src"
out = "out"
libs = ["lib"]
evm_version = "cancun"
solc_version = "0.8.26"
optimizer = true
optimizer_runs = 99999

[fmt]
line_length = 120
```

Submodules: `lib/forge-std`, `lib/openzeppelin-contracts`, `lib/openzeppelin-contracts-upgradeable`, `lib/solady`.

```
forge-std/=lib/forge-std/src/
@openzeppelin/=lib/openzeppelin-contracts/contracts/
@openzeppelin-contracts-upgradeable/=lib/openzeppelin-contracts-upgradeable/contracts/
solady/=lib/solady/src/
```

`.env` (git-ignored, copy from `.env.example`): `BSC_RPC_URL` (chain 56) and `BSC_TESTNET_RPC_URL` (chain 97). A test is skipped when its variable is unset. Use your own node or a provider key: fork tests make thousands of state reads and public nodes rate limit and prune state. Public endpoints for a single test: `https://bsc-dataseed.bnbchain.org`, `https://bsc-testnet-dataseed.bnbchain.org`.

## Layout

```
src/
├── flap/                    required and immutable: spec files and recommended bases
│   ├── ILaunchVaultSpec.sol
│   ├── DirectLaunchVaultBase.sol
│   ├── DirectLaunchVaultFactoryBase.sol
│   ├── ILauncher.sol
│   ├── LauncherBase.sol
│   ├── LauncherHelper.sol
│   ├── LauncherFactoryBase.sol
│   ├── IPortal.sol
│   ├── IVaultSchemas.sol
│   ├── IDividend.sol
│   ├── IStrategy.sol
│   ├── Distribution.sol
│   ├── LaunchVaultAddresses.sol
│   └── LaunchExtensionHelper.sol
├── vault/                   SplitVault(+Factory), StakeMineVault(+Factory)
├── launcher/                MintLauncher(+Factory)
└── launcher-vault/          CrowdLauncher(+Factory), CrowdVault(+Factory)
test/
├── ForkBase.sol
├── ForkAddresses.sol
├── LauncherDescription.t.sol
├── vault/                   SplitVault.*, StakeMine.*
├── launcher/                MintLauncher.*
└── launcher-vault/          Crowd.*
```

Signatures of `src/flap` are in `interfaces.md`.

## Commands

```bash
forge install
git submodule update --init --recursive
cp .env.example .env
set -a && . ./.env && set +a
forge test --match-path "test/**/*.fork.t.sol"
forge test --match-path "test/launcher/*"
forge test --match-path "test/**/*.BSCTest.*"
forge create src/vault/YourVaultFactory.sol:YourVaultFactory --rpc-url https://bsc-dataseed.bnbchain.org --account deployer --broadcast
```

`forge install` and `git submodule update --init --recursive` are alternatives. `LauncherDescription.t.sol` needs no RPC.

## MintLauncher (Launcher only)

`src/launcher/MintLauncher.sol`: `contract MintLauncher is LauncherBase, Initializable, IStrategy`. Target-based contribution round ending in one launch.

```solidity
struct MintConfig {
    string name;
    string symbol;
    string meta;
    bytes32 salt;
    uint256 targetRaise;
    uint256 saleDuration;
}
```

| Item                                                                                    | Value / behaviour                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TOTAL_SUPPLY`                                                                          | `1_000_000 ether`                                                                                                                                                                                                                                                                                                                                         |
| `POOL_TOKEN`                                                                            | `TOTAL_SUPPLY / 2`; the other half (`DISTRIBUTED_TOKEN`) returns to the Launcher                                                                                                                                                                                                                                                                          |
| `constructor()`                                                                         | `_disableInitializers()`                                                                                                                                                                                                                                                                                                                                  |
| `initialize(address hub_, address creator_, MintConfig calldata c) payable initializer` | Rejects zero `hub_`/`creator_`, zero salt/target/duration; stores config, `saleDeadline = block.timestamp + saleDuration`; requires `msg.value == IPortal(hub_).SALT_LOCK_FEE()`; calls `lockSalt{value: fee}(c.salt, uint8(DIRECT_V2_POOL_TAX))` so the Launcher is the locker.                                                                          |
| `_getHub()`                                                                             | Returns stored `hub`.                                                                                                                                                                                                                                                                                                                                     |
| `_description()`                                                                        | name, symbol, `quoteToken = address(0)`, `targetRaise`, `poolTokenRatio = POOL_TOKEN * 1e18 / TOTAL_SUPPLY`, EN/ZH title and summary constants.                                                                                                                                                                                                           |
| `contribute() payable`                                                                  | Reverts `LaunchInProgress` while launching, `SaleClosed` at/after deadline, `ZeroContribution`, `TargetExceeded` if `raised + msg.value > targetRaise`. The call that makes `raised == targetRaise` runs `_launch()`.                                                                                                                                     |
| `refund()`                                                                              | Only if not launched, target not reached and deadline passed (`RefundUnavailable` otherwise). Zeroes contribution, lowers `raised`, sends BNB.                                                                                                                                                                                                            |
| `_launch()`                                                                             | `Distribution{EXPLICIT, strategy: address(this), amount: DISTRIBUTED_TOKEN, configData: ""}`, empty `CreatorBuyParams`, sets `launching = true`, calls `IPortal(hub).launchTaxTokenV2{value: targetRaise}(p, dist, creatorBuy)`, then stores `token`, `pool`, `launched`.                                                                                 |
| `initializeDistribution(token_, amount, bytes, bytes32) onlyHub`                        | Only while `launching` and once; `amount` must equal `DISTRIBUTED_TOKEN`; pulls with `safeTransferFrom(msg.sender, ...)`; emits `FlapDistributionInitialized`.                                                                                                                                                                                            |
| `claim()`                                                                               | After launch: pays `contributions * DISTRIBUTED_TOKEN / targetRaise - claimed`.                                                                                                                                                                                                                                                                           |
| `_buildParams()`                                                                        | `quoteToken = 0`, `dexId = 0`, `poolQuote = targetRaise`, `poolToken = POOL_TOKEN`, buy 300 / sell 500 bps, `taxDuration = 30 days`, `antiFarmerDuration = 1 days`, `antiSniperMode = 0`, `exemptWindow = 0`, no exempt addresses, `creatorBuyQuote = 0`, creator extension via `LaunchExtensionHelper.encodeCreator(creator)`, `commissionReceiver = 0`. |
| `_feeConfigs()`                                                                         | `DEFLATION` 1000, `LP_BPS` 1500, `DIVIDEND` 7500 with `dividendToken = address(0)` and `minimumShareBalance = TOTAL_SUPPLY / 1000` (0.1%, the cap).                                                                                                                                                                                                       |
| Events                                                                                  | `Contributed`, `Launched(token, pool, poolQuote, poolToken)`, `Claimed`, `Refunded`.                                                                                                                                                                                                                                                                      |

`MintLauncherFactory is LauncherFactoryBase`: immutables `hub`, `guardian`, `beacon`; constructor `(address hub_, address guardian_)` deploys `MintLauncher` and `new UpgradeableBeacon(address(this), impl)`. `_newLauncher` decodes `MintConfig`, deploys `LibClone.deployDeterministicERC1967BeaconProxy(beacon, config.salt)`, calls `initialize{value: msg.value}(hub, creator, config)`, emits `MintLauncherCreated(factory, launcher, creator, launchSalt)`. `upgradeVaultImplementation` is `onlyGuardian` and emits `FlapLauncherImplementationUpgraded`. `beaconImplementation()` reads the beacon. `launcherDataSchema()` lists `name`, `symbol`, `meta`, `salt` (bytes32), `targetRaise` (uint256, 18 decimals), `saleDuration`. No owner, pause, fee withdrawal or allowlist.

Call path:

```
Portal.newLauncher{value: fee}(factory, abi.encode(MintConfig))
  -> factory.newLauncher(creator, data)
  -> LibClone.deployDeterministicERC1967BeaconProxy(beacon, config.salt)
  -> MintLauncher.initialize{value: fee}(hub, creator, config)
Portal records {factory} for the new Launcher.
```

## SplitVault (Vault only)

`SplitVaultFactory is DirectLaunchVaultFactoryBase`: `vaultData = abi.encode(SplitVault.Recipient[])` with `struct Recipient { address recipient; uint16 bps; }`. Constructor `(address weth_)`. `newVault` (`onlyHub`): `_validateLaunch`, `_requireNoReserveDistribution`, strict `_decodeRecipients` (length must be exactly `64 + n * 64`, offset 32, `1 <= n <= MAX_RECIPIENTS (10)`, non-zero unique recipients, each bps non-zero, sum exactly 10000), maps native quote to `weth`, deploys a beacon proxy salted by `bytes32(uint256(uint160(token)))`, calls `initialize(token, quoteToken, weth, recipients)`. `isQuoteTokenSupported` returns true for any quote. `tokenCreationPolicies` is empty. Errors: `NoRecipients`, `TooManyRecipients(got, max)`, `NonCanonicalVaultData`, `ZeroRecipient`, `ZeroRecipientBps(recipient)`, `DuplicateRecipient`, `InvalidBpsSum(got)`.

`SplitVault is DirectLaunchVaultBase, Initializable`: re-checks recipients in `initialize`. `receive()` and `sync()` run `_syncRevenue()` (balance delta over `accountedQuote`, credits each recipient by bps, rounding dust to the last one, emits `FlapSplitVaultReceived(amount)`). `claim()` zeroes `claimable`, pays native or ERC-20, then lowers `accountedQuote` after the transfer, emits `FlapSplitVaultClaimed`. `version()` returns `"v1.0.0"`. `description()` lists each recipient as `0x…=NNNNbps`:

```
SplitVault: 100% of this vault's quote revenue is split across 3 recipients, no fee: 0x…1111=5000bps; 0x…2222=3000bps; 0x…3333=2000bps; each recipient pulls its share via claim().
```

`vaultUISchema()` exposes `claimable(address)`, `claimed(address)`, `recipients(uint256)` and `claim()`.

## StakeMineVault (Vault that takes the reserve)

`StakeMineVaultFactory`: constructor `(address weth_)`. Constants: `RESERVE_BPS = 8000`, `DEV_VEST_BPS = 100`, `DEV_CAP_BPS = 15_000`, `DEV_VEST_DURATION = 30 days`, `MINING_DURATION = 90 days`, `MAX_TIERS = 5`, `MAX_LOCK = 365 days`, `MIN_MULTIPLIER_BPS = 10_000`, `MAX_MULTIPLIER_BPS = 30_000`. `newVault` requires `d.target == VAULT` (`WrongDistributionTarget`), `poolQuote > 0` (`ZeroPoolQuote`), `d.amount == totalSupply * 80%` (`WrongReserveAmount`), `poolToken + d.amount == totalSupply` (`SupplyMismatch`), a DIVIDEND slot paying in the quote (`MissingDividendSlot`, `DividendMustPayInQuote`). `vaultData = abi.encode(StakeMineVault.Tier[])` or empty for the default tiers 30 days x1, 90 days x1.5, 180 days x2 (`struct Tier { uint32 lockDuration; uint16 multiplierBps; }`); locks and multipliers strictly increasing, else `BadTiers`. `dev` = the launch caller, `devVestAmount = totalSupply * 1%`, `devQuoteCap = poolQuote * 1.5`. `tokenCreationPolicies` publishes the three rules.

`StakeMineVault is DirectLaunchVaultBase, Initializable, ReentrancyGuardUpgradeable, IStrategy`:

| Function                                                              | Behaviour                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `initializeDistribution` (`onlyHub`, `nonReentrant`)                  | `token == taxToken`, once, `amount == reserveAmount`; checks received balance; approves and `deposit`s all of it into `_getTokenDockRouter()`; sets `miningPool = amount - devVestAmount`, `rewardRate = pool / miningDuration`, `periodFinish`; emits `FlapDistributionInitialized`, `FlapStakeMineReserveDocked`. |
| `stake(uint256 amount, uint8 tier)`                                   | Fee-on-transfer safe; weight `received * multiplierBps / 10000`; returns position id.                                                                                                                                                                                                                               |
| `claim(uint256 id)`                                                   | Mining reward, never blocked by the lock; paid by `withdraw` from the dock.                                                                                                                                                                                                                                         |
| `unstake(uint256 id)`                                                 | After `unlockAt`; pays pending reward and returns the stake.                                                                                                                                                                                                                                                        |
| `pendingReward(user, id)`, `positionsLength`, `positionOf`, `tiers()` | Views.                                                                                                                                                                                                                                                                                                              |
| `receive()`, `sync()`                                                 | Balance delta; 20% (`DEV_QUOTE_BPS = 2000`) to `devClaimable` until `devQuoteCap`, rest to `pendingDividend`. Storage writes only.                                                                                                                                                                                  |
| `flushDividends()`                                                    | Permissionless; no-op while the token has no dividend shareholders; wraps native into WETH, approves and `IDividend.deposit`s; lowers baseline.                                                                                                                                                                     |
| `claimDevQuote()`, `claimDevVested()`                                 | Permissionless; always pay `dev`. Vesting is linear over `devVestDuration`, paid from the dock.                                                                                                                                                                                                                     |
| `vaultSpecVersion()`, `version()`                                     | `"pl-v1"`, `"v1.0.0"`.                                                                                                                                                                                                                                                                                              |

Mining only emits while someone is staked (the window is pushed out while `totalWeight == 0`). Staked tokens earn no dividends while staked because the Portal excludes the vault. Storage gap `uint256[23] __gap`.

## Crowd pair (Launcher + Vault)

```
creator ──Portal.newLauncher(CrowdLauncherFactory, config)──▶ CrowdLauncher   (locks its own salt)
contributors ──contribute()──▶ CrowdLauncher
CrowdLauncher ──launchTaxTokenV2(...)──▶ Portal ──newVault(...)──▶ CrowdVaultFactory ──deploys──▶ CrowdVault
                                         Portal ──initializeDistribution(...)──▶ CrowdLauncher   (the reserved half)
```

`CrowdConfig` = `MintConfig` plus `address vaultFactory` and `uint16 contributorBps`. `CrowdLauncher` mirrors `MintLauncher` (same supply split, `EXPLICIT` distribution to itself, contribute/refund/claim), exposes `launching` publicly, and uses fee slots `VAULT` 8000 (`vaultData = abi.encode(address(this), contributorBps)`) and `DEFLATION` 2000, with no marketing or dividend slot.

`CrowdLauncherFactory`: constructor `(hub_, guardian_, pairedVaultFactory_)`; `MIN_TARGET = 1 ether`, `MAX_TARGET = 10_000 ether`, `MAX_SALE_DURATION = 30 days`; rejects non-canonical `data` (re-encode compare), wrong vault factory, `contributorBps` outside 1000 to 9000, out-of-range target or duration, empty name/symbol/salt.

`CrowdVaultFactory`: constructor `(launcherFactory_)`; uses the base's chain-registry `_getHub()`. `newVault` checks `getLauncher(creator).launcherFactory == launcherFactory` (`NotFromLauncherFactory`), `vaultData.length == 64` and names the calling Launcher, `contributorBps` in range, native quote only, VAULT slot exactly 8000 bps, the Launcher is `launching()` with `raised == targetRaise`, no reserve to the vault. Deploys the vault salted by the token address.

`CrowdVault`: native BNB only. Revenue = `balance + totalPaid`. `entitled(account) = rev * contributorBps / 10000 * contributions(account) / targetRaise`, plus `rev - pool` for the creator. `claim()`, `claimable()`, `sync()`, `version() = "v1.0.0"`. Contributions are frozen once the target is reached, so the split is final.

The test deploys the vault factory first with the predicted Launcher factory address (`vm.computeCreateAddress`), then the Launcher factory.

## Fork tests

`ForkBase` forks the chain, asserts `ForkAddresses.portal == LaunchVaultAddresses.hub()` and the Guardian match, requires Portal `version() >= v1.1.2`, funds plain test accounts (not `makeAddr`, which can collide with live accounts carrying EIP-7702 code), and starts every test with creation paused by pranking the ProxyAdmin owner. Helpers: `_mineSalt` (token address ending `0x7777`), `_buy` / `_sell` on the V2 router, `_generateTaxAndDispatch` (warp 601 s, trade until the TaxProcessor holds quote, then `dispatch()`), `_openLauncherFactory` / `_openVaultFactory` (`set…Multiplier(factory, 10_000, true)`), `_unpause`, `_newLauncher` (pays `SALT_LOCK_FEE()`), log decoders for `FlapDirectLaunched` and `FlapNewLauncherCreated`.

| Test                  | Covers                                                                                                                                                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MintLauncher`        | Unopened factory refused; contributions to target; launch shows the real creator; claims (40/60); refund after a missed target; one launch per Launcher; description JSON equals the event payload.                                          |
| `Crowd`               | Launcher factory alone covers the launch; a disabled Launcher factory blocks it (`CreationPaused()`) even with the Vault side open; full journey with trading, tax and every claim; a stranger launch is refused (`NotFromLauncherFactory`). |
| `SplitVault`          | Unpaused ordinary launch (`poolToken == totalSupply`, 10 BNB) with a VAULT slot of 9000 bps; vault at the deterministic address; claims match recognized revenue; baseline returns to 0.                                                     |
| `StakeMine`           | Launch without the reserve refused; without a dividend slot refused; reserve fully docked in the open dock; tier weights x1 and x2; lock enforced; dev vest; 20% dev revenue; dividends flushed in WBNB; only the Guardian upgrades.         |
| `LauncherDescription` | Exact v1 JSON, escaping of `name`/`symbol`, rendered size under 4,096 bytes (no RPC).                                                                                                                                                        |

Each example has `<Example>.fork.t.sol` (abstract scenarios), `<Example>.BSC.fork.t.sol` and `<Example>.BSCTest.fork.t.sol` (one-line `_addrs()` overrides).

## Build your own

Vault: inherit `DirectLaunchVaultBase`, implement `description()`, `vaultUISchema()`, an initializer and balance-delta revenue logic; factory inherits `DirectLaunchVaultFactoryBase` and implements `newVault` (`onlyHub`, `_validateLaunch` first), `isQuoteTokenSupported`, `vaultDataSchema`, `tokenCreationPolicies`, `upgradeVaultImplementation` (`onlyGuardian`). Test, deploy with `forge create`, then put the factory in the launch's VAULT slot.

Launcher: inherit `LauncherBase`, store the Portal and return it from `_getHub()`, implement `_description()`, lock the salt in the initializer, call `_launchOnHub(p, distribution, creatorBuy)` (or the Portal directly) when the mechanism completes. Factory inherits `LauncherFactoryBase` and implements `_newLauncher`, `launcherDataSchema`, `upgradeVaultImplementation` (`onlyGuardian`). Pair with a Vault if needed and test against the live Portal fork.

Then contact Flap for the audit; until it passes, vaults show as `UNVERIFIED`.
