# Indexing Pool Launch: Events and On-Chain Reads

Source: https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-an-indexer, https://github.com/flap-sh/FlapPoolLaunchVaultExample (`test/ForkBase.sol`, `src/flap/IDividend.sol`)

Pool Launch has one entry contract per chain, the Pool Launch `Portal` (`0x000042108465206185A077Edc3F3fd2b49060000` on BNB Chain and BNB Chain Testnet). Every Pool Launch event below is emitted by that proxy unless noted. It is a different contract from the bonding curve `Portal`: a Pool Launch token never appears in the bonding curve's events, and the other way round. Unless noted, event fields are not indexed: decode them from the log data.

## Events

### Launcher

| Event                                                                                                    | Required              | Description, default when missing                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FlapNewLauncherCreated(address launcher, address launcherFactory, address creator, string description)` | If you list Launchers | A Launcher was created through an enabled factory. `description` is the Launcher's v1 JSON. Missing: no Launcher (the token was launched directly). `""`: no description; call `description()` on the Launcher. |
| `FlapLauncherFactoryMultiplierSet(address factory, uint16 multiplierBps, bool enabled)`                  | Optional              | A Launcher factory was enabled, disabled or given a new floor multiplier. Missing: the factory is not enabled (`(false, 10000)`).                                                                               |

Topic hashes used by the repo tests:

```solidity
bytes32 constant LAUNCHED_TOPIC = keccak256("FlapDirectLaunched(address,uint8,address,bytes32,bytes)");
bytes32 constant LAUNCHER_CREATED_TOPIC = keccak256("FlapNewLauncherCreated(address,address,address,string)");
```

The 4-argument `FlapNewLauncherCreated` (with `description`) exists since Portal `v1.1.2`.

### Token creation

| Event                                                                                              | Required           | Description, default when missing                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `FlapDirectLaunched(address token, uint8 kind, address creator, bytes32 schemaId, bytes data)`     | Required           | The single launch record, one per Pool Launch token. `kind`: `0` = `DIRECT_V2_POOL_TAX` (the only kind today). For `schemaId == keccak256("DirectLaunchV2(DirectLaunchV2Data)")`, decode `data` as `DirectLaunchV2Data`. An unknown `schemaId` is a newer layout: skip it. `creator` is the caller, or the user a Launcher declared through the creator extension. |
| `FlapNewVaultCreated(address token, address vault, address vaultFactory, address creator)`         | If you show vaults | Emitted right after `FlapDirectLaunched` when the launch has a `VAULT` slot. Missing: no vault.                                                                                                                                                                                                                                                                    |
| `FlapDistributionExecuted(address token, uint8 target, address strategy, uint256 amount)`          | Optional           | The dev-reserved remainder was handed to a strategy. `target`: `0` NONE, `1` EXPLICIT, `2` VAULT. Missing: no remainder distributed at launch (see `pendingRemainder`).                                                                                                                                                                                            |
| `FlapSaltLocked(address locker, bytes32 salt, address tokenAddress, uint8 launchKind, uint256 ts)` | Optional           | A launch salt (future token address) was reserved. Useful to show a token before it launches.                                                                                                                                                                                                                                                                      |
| `FlapSaltUsed(address locker, bytes32 salt, address tokenAddress, uint8 launchKind, uint256 ts)`   | Optional           | A reserved salt was used by the launch.                                                                                                                                                                                                                                                                                                                            |

```solidity
struct DirectLaunchV2Data {
    uint256 nonce;
    uint256 ts;
    uint8 tokenVersion;
    address quoteToken;
    uint8 migratorType;
    uint256 initialPriceWad;
    string name;
    string symbol;
    string meta;
    address pool;
    uint256 totalSupply;
    uint8 antiSniperMode;
    uint16 maxBuyBps;
}
```

| Field             | Meaning                                                   |
| ----------------- | --------------------------------------------------------- |
| `nonce`           | Global launch nonce (shared with bonding-curve launches). |
| `ts`              | Launch block timestamp.                                   |
| `tokenVersion`    | `TOKEN_DIRECT_TAXED` (0).                                 |
| `quoteToken`      | Quote side of the pool, `address(0)` = native.            |
| `migratorType`    | Always `V2_MIGRATOR`.                                     |
| `initialPriceWad` | Opening price, quote per token, 1e18 fixed point.         |
| `meta`            | IPFS CID of the metadata JSON.                            |
| `pool`            | The V2 pool.                                              |
| `totalSupply`     | 18 decimals.                                              |
| `antiSniperMode`  | Always 0 in this version.                                 |
| `maxBuyBps`       | Always 0 on this path.                                    |

### Graduation

| Event                               | Required | Description                                                                                                                                                                                          |
| ----------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FlapTokenGraduated(address token)` | Required | The launch met its graduation floor. For `DIRECT_V2_POOL_TAX` it is emitted only inside the launch transaction. Missing: the token did not graduate and, for this kind, never will (show it as New). |

A future kind may graduate later through a progress mechanism, so index graduation by `(token, kind)` and keep listening after the launch transaction.

### Token activity (emitted by each `FlapDirectTaxToken`)

| Event                                                                                                      | Required | Description                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `FlapTokenBalanceChanged(address from, address to, uint256 value, uint256 fromBalance, uint256 toBalance)` | Optional | Same as ERC-20 `Transfer` plus both balances after the transfer (`address(0)` = mint/burn). Missing: use `Transfer` and read balances. |
| `FlapTaxLiquidationError(bytes reason)`                                                                    | Optional | The token tried to swap its accumulated tax and the swap failed. The trade itself still succeeded.                                     |

Trades happen on the token's V2 pool: index the pool's standard `Swap` / `Sync` events.

### Other Portal events

| Event                                                                                                           | Description                                                                                                          |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `FlapVaultFactoryRegistered(address factory, bool enabled, bool official, uint8 riskLevel)`                     | A vault factory's full current configuration. Missing: unregistered (`UNVERIFIED`).                                  |
| `FlapAuditReportSubmitted(address indexed taxToken, address indexed auditor, uint8 riskLevel, string ipfsCid)`  | A token's own risk level changed after an audit. Missing: the token's level is its factory's.                        |
| `FlapVaultWhitelisted(address indexed token, address indexed vault)`                                            | A low-risk vault's reserve became eligible for the verified Token Dock. Missing: the reserve stays in the open dock. |
| `FlapVaultFactoryMultiplierSet(address factory, uint16 multiplierBps, bool enabled)`                            | A vault factory's floor multiplier or enabled flag changed.                                                          |
| `FlapLaunchQuoteConfigSet(uint8 indexed kind, address indexed quoteToken, bool enabled, uint256 quotePriceUsd)` | A quote token was enabled or disabled for a kind, or its USD price changed.                                          |
| `FlapCreationPausedSet(bool paused)`                                                                            | Creation was paused or resumed for callers that no enabled factory covers.                                           |

Events from other contracts: `FlapDistributionInitialized(address token, uint256 amount)` (emitted by the strategy), `FlapTokenDockDeposited(address token, address owner, uint256 amount)` and `FlapTokenDockWithdrawn(address token, address owner, address to, uint256 amount)` (docks), and the `IDividend` tracker events (`FlapDividendDeposited`, `FlapDividendDistributed`, ...; see `interfaces.md`).

### Suggested flow

1. Subscribe to `FlapNewLauncherCreated` to list Launchers as soon as they are created.
2. On `FlapDirectLaunched`, check `schemaId`, decode `DirectLaunchV2Data`, store token, pool, quote token, supply and opening price.
3. In the same transaction, pick up `FlapNewVaultCreated`, `FlapDistributionExecuted` and `FlapTokenGraduated` for the same token. No `FlapTokenGraduated`: mark the token New.
4. If the launch came from a Launcher, link it: the Launcher calls `launchTaxTokenV2` itself, so the launch transaction's `to` is the Launcher address, and `getLauncher(to)` confirms it is a recorded Launcher. Its `FlapDirectLaunched.creator` is the user the Launcher declared. The Portal has no public read for token to Launcher.
5. Follow the token's `FlapTokenBalanceChanged` and its pool's swaps.

## Reads (views on the Pool Launch Portal proxy)

### getLaunchToken

```solidity
struct LaunchTokenState {
    uint8 kind;
    uint8 tokenVersion;
    uint8 externalVenue;
    uint8 dexId;
    uint8 quoteTokenType;
    address quoteTokenAddress;
    uint8 status;
    uint256 circulatingSupply;
    uint256 pendingRemainder;
    address pool;
    uint8 poolType;
    bytes venueData;
    uint256 totalSupply;
}

function getLaunchToken(address token) external view returns (LaunchTokenState memory state);
```

`kind`: 0 = `DIRECT_V2_POOL_TAX`. `tokenVersion`: 0 = `TOKEN_DIRECT_TAXED`. `externalVenue`: MigratorType (`V2_MIGRATOR`). `quoteTokenType`: native vs ERC-20. `quoteTokenAddress`: `address(0)` = native. `status`: `6` = Created (pool not seeded yet), `4` = DEX. `pendingRemainder`: dev-reserved tokens a distribution may still hand out. `poolType`: 0 = V2. `venueData`: empty for V2. Reverts `LaunchTokenNotFound` for a token not launched through Pool Launch, so it doubles as "is this a Pool Launch token?". Enum fields are `uint8` so a newer enum value never breaks decoding.

### getLaunchAllocation

```solidity
struct LaunchAllocationView {
    uint256 totalSupply;
    uint256 poolToken;
    uint256 poolQuote;
}

function getLaunchAllocation(address token) external view returns (LaunchAllocationView memory allocation);
```

Opening price `poolQuote / poolToken`; `totalSupply - poolToken` is the reserved supply. Tokens launched before this record existed return `0` for both seed amounts.

### getLaunchVault / getLaunchVaultInfo

```solidity
function getLaunchVault(address token) external view returns (address vault, address vaultFactory);

struct LaunchVaultInfo {
    address vault;
    address vaultFactory;
    bool isOfficial;
    uint8 riskLevel;
    uint8 category;
}

function getLaunchVaultInfo(address token) external view returns (LaunchVaultInfo memory info);
```

`riskLevel`: 0 UNVERIFIED, 1 LOW, 2 LOW_MEDIUM, 3 MEDIUM, 4 HIGH. Both are zero when the launch had no `VAULT` slot.

### getLauncher / launcherFactoryMultiplier

```solidity
struct LauncherRecord { address launcherFactory; }

function getLauncher(address launcher) external view returns (LauncherRecord memory record);
function launcherFactoryMultiplier(address factory) external view returns (bool enabled, uint16 multiplierBps);
```

`getLauncher` is zero for an address not created through `Portal.newLauncher`, so it verifies a Launcher's origin.

### graduationFloorV2

```solidity
struct GraduationFloorParams {
    address quoteToken;
    uint256 quotePriceUsd;
    uint256 poolQuote;
    uint256 poolToken;
    uint256 totalSupply;
    address vaultFactory;
}

struct GraduationFloorResultV2 {
    bool meetsFloor;
    uint256 floorUsdWad;
    uint256 quoteUsdWad;
    uint16 multiplierBps;
    bool meetsCreateFloor;
    uint256 createFloorUsdWad;
}

function graduationFloorV2(GraduationFloorParams calldata params) external view returns (GraduationFloorResultV2 memory);
function graduationFloorV2ForLauncher(GraduationFloorParams calldata params, address launcher) external view returns (GraduationFloorResultV2 memory);
```

| Field               | Meaning                                                       |
| ------------------- | ------------------------------------------------------------- |
| `quoteToken`        | `address(0)` = native.                                        |
| `quotePriceUsd`     | Quote token USD price, 18-decimal (from `launchQuoteConfig`). |
| `vaultFactory`      | The launch's VAULT-slot factory, `address(0)` = none.         |
| `meetsFloor`        | Will graduate.                                                |
| `floorUsdWad`       | Graduation floor, USD of pool quote, 18-decimal.              |
| `quoteUsdWad`       | USD value of `poolQuote`.                                     |
| `multiplierBps`     | Multiplier used (`10000` = 1x).                               |
| `meetsCreateFloor`  | `false` means the launch reverts `LaunchLiquidityTooLow`.     |
| `createFloorUsdWad` | Creation floor.                                               |

- For a launch a Launcher will make, use `graduationFloorV2ForLauncher`: it also applies the Launcher factory's multiplier (an enabled Vault factory's multiplier comes first).
- Both floors are the total USD value of the pool quote, not a price per token.
- Shortfall: `shortfallUsd = max(0, floorUsdWad - quoteUsdWad)`; in quote units `shortfallUsd * 1e18 / quotePriceUsd`, then scale to the quote token's decimals.
- The older `graduationFloor()` returns only the first four fields. After a launch, graduation is final: use `FlapTokenGraduated`.

### launchQuoteConfig

```solidity
function launchQuoteConfig(uint8 kind, address quoteToken) external view returns (bool enabled, uint256 quotePriceUsd);
```

### Salt lock

`getSaltLock(salt)` returns `(locker, launchKind, isUsed)`. `SALT_LOCK_FEE()` returns the lock fee.

### Other Portal reads in the repo `IPortal`

`featureFlags()` returns the raw creation-gate bitmask (bit 0 = creation paused). The fork tests also call `version() returns (string)` on the Portal (through their own `IVersioned` interface) and require at least `v1.1.2`.

## The token and its pool

A Pool Launch token is a `FlapDirectTaxToken` (ERC-20). Besides standard ERC-20 reads:

| Read                                           | Returns                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------- |
| `mainPool()`                                   | The V2 pool it was launched into                                    |
| `quoteToken()`                                 | Quote token of the pool                                             |
| `buyTaxRate()`, `sellTaxRate()`, `taxRate()`   | Tax in bps (`taxRate` is the larger)                                |
| `taxExpirationTime()`                          | When the tax ends                                                   |
| `taxProcessor()`, `dividendContract()`         | Contracts that split the tax and pay dividends                      |
| `metaURI()`                                    | IPFS CID of the metadata JSON (fetch through the Flap IPFS Gateway) |
| `maxSupply()`, `launchBlock()`, `launchTime()` | Supply and launch time                                              |

For price and depth, call `getReserves()` and `token0()` on `mainPool()`; price is the quote reserve divided by the token reserve. `TaxTokenHelper.getTaxTokenInfoV2(token)` also works for Pool Launch tokens: tax split, cumulative statistics, dividend token and the vault with its risk level in one call (struct documented on the bonding curve indexer page, not covered here).

TaxProcessor reads used by the fork tests: `dispatch()`, `feeQuoteBalance()`, `marketQuoteBalance()`, `pendingDividendQuoteTokenBalance()`, `lpQuoteBalance()`. Calling `dispatch()` pushes liquidated tax to the fee slots.
