# Launch Parameters: launchTaxTokenV2, Fee Slots, Distribution, Salt Lock, Errors

Source: https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-on-pool-launch (Launch parameters, Reserved tokens, Errors), https://github.com/flap-sh/FlapPoolLaunchVaultExample (`src/flap/IPortal.sol`, `Distribution.sol`, `IStrategy.sol`, README)

## Entry point

```solidity
function launchTaxTokenV2(
    IPortalTypes.CreateTaxTokenParams calldata p,
    Distribution calldata distribution,
    IPortalTypes.CreatorBuyParams calldata creatorBuy
) external payable returns (address token, address pool);
```

One transaction creates the tax token (and, with a `VAULT` slot, its vault), seeds the V2 pool with `poolToken` and `poolQuote` and burns the LP, hands the rest of the supply to `distribution`, then runs the optional creator first buy. The token trades from that block. On mainnet during the beta it is called by a Launcher (creation is paused for other callers unless an enabled factory covers them). The `(kind, quoteToken)` pair must be enabled by Flap (`LaunchQuotePairNotEnabled`; check `launchQuoteConfig(kind, quoteToken)`).

## CreateTaxTokenParams

```solidity
struct CreateTaxTokenParams {
    string name;
    string symbol;
    string meta;
    uint256 totalSupply;
    bytes32 salt;
    address quoteToken;
    uint8 dexId;
    uint256 poolQuote;
    uint256 poolToken;
    uint16 buyTaxRate;
    uint16 sellTaxRate;
    uint32 taxDuration;
    uint32 antiFarmerDuration;
    FeeConfig[] feeConfigs;
    uint8 antiSniperMode;
    uint32 exemptWindow;
    address[] exemptAddrs;
    uint256 creatorBuyQuote;
    bytes32 extensionID;
    bytes extensionData;
    address commissionReceiver;
}
```

| Field                          | Rule                                                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`, `symbol`               | Token name and symbol (set on-chain; not part of the metadata JSON).                                                                                                                        |
| `meta`                         | Metadata CID from the Flap IPFS Gateway (`ipfs-gateway.md`).                                                                                                                                |
| `totalSupply`                  | Chosen by the creator: 100 to 10^15 tokens, 18 decimals (`[MIN_SUPPLY, MAX_SUPPLY]`).                                                                                                       |
| `salt`                         | Vanity salt; the token address must end in `7777` (reuses the salt lock).                                                                                                                   |
| `quoteToken`                   | `address(0)` = native. Raw, no WBNB normalization.                                                                                                                                          |
| `dexId`                        | `0`.                                                                                                                                                                                        |
| `poolQuote`                    | Quote put into the pool, `> 0`.                                                                                                                                                             |
| `poolToken`                    | Tokens put into the pool, `> 0` and `<= totalSupply`.                                                                                                                                       |
| `buyTaxRate`, `sellTaxRate`    | bps, at most 1000 each.                                                                                                                                                                     |
| `taxDuration`                  | Seconds; validated against protocol-wide bounds (values not published).                                                                                                                     |
| `antiFarmerDuration`           | Seconds.                                                                                                                                                                                    |
| `feeConfigs`                   | Where the tax goes (below).                                                                                                                                                                 |
| `antiSniperMode`               | Must be `0` (`AntiSniperDisabled` otherwise).                                                                                                                                               |
| `exemptWindow`                 | Pass `0` (temporary tax-exempt window in seconds; `0` or empty list disables).                                                                                                              |
| `exemptAddrs`                  | Pass `[]`.                                                                                                                                                                                  |
| `creatorBuyQuote`              | Quote for the creator's first buy, `0` = none. `> 0` also bakes `antiSniperExempt` for the resolved user into the token.                                                                    |
| `extensionID`, `extensionData` | `bytes32(0)` and `0x`, or the creator extension (`LaunchExtensionHelper.encodeCreator(creator)`).                                                                                           |
| `commissionReceiver`           | `address(0)` = no commission. When set, the commission bps is derived from `max(buyTaxRate, sellTaxRate)` and paid from the protocol-fee remainder during dispatch (formula not published). |

The opening price is `poolQuote / poolToken`, and the launch must clear the creation floor (`pool-launch.md`).

## Fee slots

```solidity
enum FeeSlotType { NONE, DEFLATION, LP_BPS, MARKETING, VAULT, DIVIDEND }
struct FeeConfig { FeeSlotType feeType; uint16 bps; bytes configData; }
struct FeeConfigMarket { address marketingAddress; }
struct FeeConfigVault { address vaultFactory; bytes vaultData; }
struct FeeConfigDividend { address dividendToken; uint256 minimumShareBalance; }
```

Up to 4 slots, each type at most once, and the active (non-`NONE`) slots' bps must add up to exactly `10000`.

| Slot            | Effect                                             | `configData`                                                     |
| --------------- | -------------------------------------------------- | ---------------------------------------------------------------- |
| `NONE` (0)      | Empty slot                                         | ignored                                                          |
| `DEFLATION` (1) | Burned (to DEAD)                                   | empty                                                            |
| `LP_BPS` (2)    | Added to the pool's liquidity                      | empty                                                            |
| `MARKETING` (3) | Sent to a wallet                                   | `abi.encode(address marketingAddress)`                           |
| `VAULT` (4)     | Sent to the launch's vault, created by the factory | `abi.encode(address vaultFactory, bytes vaultData)`              |
| `DIVIDEND` (5)  | Paid to holders                                    | `abi.encode(address dividendToken, uint256 minimumShareBalance)` |

- `MARKETING` and `VAULT` cannot be combined (`VaultAndMarketingMutuallyExclusive`): a launch has either one vault or one marketing wallet.
- `dividendToken`: `address(0)` = the quote token; `0xfEEDFEEDfeEDFEedFEEdFEEDFeEdfEEdFeEdFEEd` (`MAGIC_DIVIDEND_SELF`) = the token itself; `0xC0Dec0dec0DeC0Dec0dEc0DEC0DEC0DEC0DEC0dE` (`MAGIC_DIVIDEND_COMPUTED`) = computed by the launch's vault factory (needs a `VAULT` slot and `IVaultFactoryDividend.resolveDividendToken`; factories without it are rejected); or another supported ERC-20.
- Repo NatSpec: in the current release a non-quote dividend asset is allowed only when the DIVIDEND slot has `bps == 0` (tracker-only); with `bps > 0` it must be the quote token (unless `NON_QUOTE_DIVIDEND_ENABLED` is on) or the launch reverts.
- `minimumShareBalance` must be between 0.001% and 0.1% of `totalSupply`, validated whenever a DIVIDEND slot is supplied (including `bps == 0`).

## Distribution

```solidity
enum DistributionTarget { NONE, EXPLICIT, VAULT }

struct Distribution {
    DistributionTarget target;
    address strategy;
    uint128 amount;
    bytes configData;
}
```

Everything not in the pool (`totalSupply - poolToken`) must be handed out in the launch through `distribution`. There is no post-launch distribution entry point.

| `target`       | Who receives it                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| `NONE` (0)     | Nobody: `amount` must be `0`, so the whole supply must be in the pool.                                           |
| `EXPLICIT` (1) | The `strategy` contract you name (non-zero), for example the Launcher itself or the shared `AllocationStrategy`. |
| `VAULT` (2)    | The launch's vault. `strategy` is ignored and overwritten with the resolved vault.                               |

A leftover above 1 token reverts `ExcessiveRemainder`; up to 1 token of rounding dust is burned. `EXPLICIT` without a strategy reverts `ExplicitStrategyRequired()`; `VAULT` without a `VAULT` slot reverts `NoLaunchVault(token)`.

The receiver implements `IStrategy`. The Portal approves it for exactly `amount` and calls:

```solidity
interface IStrategy {
    event FlapDistributionInitialized(address token, uint256 amount);
    function initializeDistribution(address token, uint256 amount, bytes calldata configData, bytes32 salt) external;
}
```

The strategy must pull all of `amount` from `msg.sender`; the Portal reverts `AllowanceNotFullyConsumed` if any allowance is left. The event is emitted by the strategy, so the log's emitter identifies it. Strategies that deploy or predict deterministic distributors must fold `salt` into the address derivation.

`AllocationStrategy` (shared, `0x000051353ef814E4779B692cb2Bb3A6Cb3710000`): launch with `target = EXPLICIT`, `strategy = ALLOCATION_STRATEGY`, `configData = abi.encode(creator)`. Tokens are held there and only that creator can hand them out, in one or more calls, until none are left: `batchAllocate(token, recipients, amounts)`, with `remainingOf(token)` showing what is left. A vault in the `VAULT` slot still receives its share of the revenue; it just does not hold the reserve. Exact parameter types of `batchAllocate` / `remainingOf` are not published.

## Creator first buy

With `creatorBuyQuote > 0`, after the pool is seeded the Portal buys that much for the caller.

```solidity
struct CreatorBuyParams {
    uint256 minOutputAmount;
    bytes permitData;
}
```

`minOutputAmount` is the buy's slippage bound and `permitData` an optional permit. The amount (`creatorBuyQuote`) and direction (quote to the new token) are not repeated here.

## Value

Native quote: `msg.value = poolQuote + creatorBuyQuote`, exactly (`IncorrectNativeValue(sent, required)` otherwise). ERC-20 quote: `msg.value = 0` and approve the Portal for `poolQuote + creatorBuyQuote`.

## Salt lock

```solidity
function SALT_LOCK_FEE() external view returns (uint256);
function lockSalt(bytes32 salt, uint8 kind) external payable;
```

`kind = 0` (`DIRECT_V2_POOL_TAX`) reserves the token address. `msg.value` must equal `SALT_LOCK_FEE()` (0.01 BNB on BNB Chain, not refundable). A salt can be locked once, the lock has no expiry, and it is used up by the launch. `lockSalt` records `msg.sender` as the locker; a locked salt can only be launched by its locker. Read with `getSaltLock(salt)` → `(locker, launchKind, isUsed)`. Events: `FlapSaltLocked`, `FlapSaltUsed`.

Mining a salt (repo `ForkBase._mineSalt`): the token address is `ClonesUpgradeable.predictDeterministicAddress(tokenImpl, salt, portal)` with `tokenImpl = 0x7777c57ff7dc441c1715b2e36fa581c48B782222` and `portal = 0x000042108465206185A077Edc3F3fd2b49060000`; accept the salt when `uint16(uint160(predicted)) == 0x7777`.

## TypeScript parameters (docs, viem style)

```ts
const p = {
  name: "My Token",
  symbol: "MTK",
  meta: metadataCid,
  totalSupply: parseEther("1000000000"),
  salt,
  quoteToken: zeroAddress,
  dexId: 0,
  poolQuote: parseEther("20"),
  poolToken: parseEther("500000000"),
  buyTaxRate: 300,
  sellTaxRate: 300,
  taxDuration: 30 * 86400,
  antiFarmerDuration: 86400,
  feeConfigs: [
    {
      feeType: 4,
      bps: 8000,
      configData: encodeAbiParameters(
        [{ type: "address" }, { type: "bytes" }],
        [VAULT_FACTORY, vaultData],
      ),
    },
    { feeType: 2, bps: 2000, configData: "0x" },
  ],
  antiSniperMode: 0,
  exemptWindow: 0,
  exemptAddrs: [],
  creatorBuyQuote: 0n,
  extensionID: zeroHash,
  extensionData: "0x",
  commissionReceiver: zeroAddress,
};
const distribution = {
  target: 2,
  strategy: zeroAddress,
  amount: p.totalSupply - p.poolToken,
  configData: "0x",
};
const creatorBuy = { minOutputAmount: 0n, permitData: "0x" };
```

This puts 50% of the supply in the pool and routes the other 50% to the vault (`target: 2`). From a Launcher: `IPortal(hub).launchTaxTokenV2{value: p.poolQuote + p.creatorBuyQuote}(p, distribution, creatorBuy)`.

## Errors

| Error                                                                                                             | Cause                                                                                              |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `LaunchQuotePairNotEnabled(kind, quoteToken)`                                                                     | The quote token is not enabled for Pool Launch.                                                    |
| `QuoteTokenCreationDisabled(quoteToken)`                                                                          | Creation with this quote token is switched off.                                                    |
| `CreationPaused()`                                                                                                | Creation is paused and the caller is not covered by an enabled factory.                            |
| `LaunchLiquidityTooLow(quoteUsdWad, requiredUsdWad)`                                                              | Below the creation floor.                                                                          |
| `IncorrectNativeValue(sent, required)`                                                                            | `msg.value` is not `poolQuote + creatorBuyQuote` (native) or `0` (ERC-20).                         |
| `SupplyOutOfRange`, `ZeroPoolAmount`, `PoolTokenExceedsSupply`, `InvalidTaxBps`                                   | A parameter is out of range.                                                                       |
| `InvalidFeeConfigBps()`, `DuplicateFeeSlot(feeType)`, `TooManyFeeConfigs`, `VaultAndMarketingMutuallyExclusive()` | The fee slots break a rule above.                                                                  |
| `ExcessiveRemainder(token, amount)`                                                                               | More than 1 token of the supply was not handed out.                                                |
| `ExplicitStrategyRequired()`, `NoLaunchVault(token)`                                                              | `EXPLICIT` without a strategy, or `VAULT` without a `VAULT` slot.                                  |
| `AntiSniperDisabled()`                                                                                            | `antiSniperMode` is not 0.                                                                         |
| `FlapSaltLockedByAnotherUser(salt, locker)`                                                                       | Someone else locked this salt.                                                                     |
| `LauncherAlreadyLaunched(launcher)`                                                                               | The Launcher already launched.                                                                     |
| `CreatorOverrideUnauthorized(caller)`, `ZeroCreatorAddress()`                                                     | The creator extension was used by a non-Launcher, or with the zero address.                        |
| `LauncherFactoryNotEnabled`                                                                                       | `newLauncher` with a factory Flap has not enabled (mainnet).                                       |
| `AllowanceNotFullyConsumed`                                                                                       | The distribution strategy did not pull its full approved `amount` (repo README).                   |
| `LaunchTokenNotFound`                                                                                             | `getLaunchToken` on a non-Pool-Launch token.                                                       |
| `QuoteTokenNotAllowed`                                                                                            | Repo `SplitVault` NatSpec: the Portal rejects an ERC-20 WETH quote (`quoteToken == WETH_ADDRESS`). |

Vault-factory errors raised inside `newVault` (`NotHub`, `MissingVaultSlot`, ...) bubble up through the launch; see `vault.md`.
