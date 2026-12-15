# Building a Pool Launch Vault and Vault Factory

Source: https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-on-pool-launch (section 1.2), https://docs.flap.sh/en/flap/v2/developers/bonding-curve/build-on-bonding-curve (sections 1.1 accounting model, 1.2 beacon proxy, 1.3 commission, 1.6 UI schemas), https://github.com/flap-sh/FlapPoolLaunchVaultExample (`src/flap/ILaunchVaultSpec.sol`, `DirectLaunchVaultBase.sol`, `DirectLaunchVaultFactoryBase.sol`, `IVaultSchemas.sol`, README)

A Pool Launch Vault works like a bonding curve vault: a factory creates one vault per token during the launch, the vault receives a share of the tax revenue, describes itself, accepts the Guardian, and is upgraded only through a beacon held by the Guardian. Differences: the factory is called by the Pool Launch Portal with the whole launch input (it validates and creates in one call), and the vault can also receive the reserved supply through the strategy interface and hold it in the Token Dock.

## Attach a vault to a launch

```solidity
p.feeConfigs[i] = IPortalTypes.FeeConfig({
    feeType: IPortalTypes.FeeSlotType.VAULT,
    bps: 8000,
    configData: abi.encode(IPortalTypes.FeeConfigVault({vaultFactory: myFactory, vaultData: abi.encode(myConfig)}))
});
```

`bps` is the vault's share of the tax revenue. The other bps go to `DEFLATION`, `LP_BPS` or `DIVIDEND`; `MARKETING` cannot be combined with `VAULT`. During `launchTaxTokenV2`, the Portal calls the factory's `newVault`, puts the returned vault in the slot, and records it (`getLaunchVault(token)`). The TaxProcessor then pays the slot's bps share of tax revenue to the vault.

## Vault Factory interface

```solidity
interface IDirectLaunchVaultFactory {
    function newVault(address token, address creator, uint8 launchKind, bytes calldata launchParams) external returns (address vault);
    function isQuoteTokenSupported(address quoteToken) external view returns (bool);
    function factorySpecVersion() external pure returns (string memory);
    function vaultDataSchema() external pure returns (VaultDataSchema memory);
    function tokenCreationPolicies() external view returns (FactoryPolicy[] memory);
    function upgradeVaultImplementation(address newImplementation) external;
}
```

| Function                                             | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `newVault(token, creator, launchKind, launchParams)` | Portal-only. Validate the launch and create the vault in one call, before the token exists. `token` is the CREATE2-predicted address (no code yet: never call it). `creator` is the launch caller (`msg.sender` of the launch; for a Launcher launch this is the Launcher contract). `launchParams = abi.encode(CreateTaxTokenParams, Distribution)` for `launchKind` `DIRECT_V2_POOL_TAX` (0). Return a non-zero address with code. |
| `isQuoteTokenSupported(quote)`                       | Truthful and consistent with `newVault`, which must revert for a quote this returns false for. `address(0)` = native. Claiming support for a quote your vault ignores strands users' revenue.                                                                                                                                                                                                                                        |
| `factorySpecVersion()`                               | `"pl-v1"` (every Pool Launch factory's version starts with `pl`).                                                                                                                                                                                                                                                                                                                                                                    |
| `vaultDataSchema()`                                  | Layout of your `vaultData` for the creation form; same structs as bonding curve. Field order and types must match `newVault`'s decoding.                                                                                                                                                                                                                                                                                             |
| `tokenCreationPolicies()`                            | UI hints mirroring `newVault`'s checks. Informational only.                                                                                                                                                                                                                                                                                                                                                                          |
| `upgradeVaultImplementation(newImpl)`                | Upgrades all vaults of this factory. Guardian-only for the low-risk badge. A factory that wants no upgrades may revert unconditionally.                                                                                                                                                                                                                                                                                              |

There is no separate `onBeforeLaunch` (unlike bonding curve): `newVault` rejects a launch by reverting.

Gate `newVault` with `onlyHub`. Otherwise anyone can pre-deploy your deterministic vault address and make the real launch revert on the CREATE2 collision. `newVault` runs before the token is deployed, so it cannot re-enter the Hub.

`p.quoteToken` is raw: `address(0)` means native, no WBNB normalization. Only `LaunchKind.DIRECT_V2_POOL_TAX` (0) exists today; reject any other kind so future kinds are opt-in.

Optional extension for a computed dividend token:

```solidity
interface IVaultFactoryDividend {
    function resolveDividendToken(address predictedToken, address quoteToken, address creator, bytes calldata vaultData) external view returns (address dividendToken);
}
```

Invoked only when `FeeConfigDividend.dividendToken == MAGIC_DIVIDEND_COMPUTED` and the launch has a VAULT slot.

## DirectLaunchVaultFactoryBase

Recommended, storage-free. Provides `onlyHub`, `onlyGuardian`, `_getHub()` / `_getGuardian()` (`internal view virtual`, from `LaunchVaultAddresses`), `factorySpecVersion()` returning `"pl-v1"`, and helpers:

| Helper                                                      | Checks / returns                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_validateLaunch(token, creator, launchKind, launchParams)` | `token` and `creator` non-zero; decodes params (rejects any kind other than 0); exactly one `VAULT` slot names this factory, with bps above zero; the quote passes `isQuoteTokenSupported`. Returns `(CreateTaxTokenParams p, Distribution d, bytes vaultData)`. |
| `_requireNoReserveDistribution(d)`                          | For a vault that does not take reserved tokens: `d.target != VAULT`, and if `d.target == NONE` then `d.amount == 0`.                                                                                                                                             |
| `_decodeLaunchParams(launchKind, launchParams)`             | Decode keyed by kind; `UnsupportedLaunchKind` otherwise.                                                                                                                                                                                                         |
| `_vaultDataFor(factory, feeConfigs)`                        | Extract this factory's `vaultData`; `VaultDataNotFound(factory)` otherwise.                                                                                                                                                                                      |

### Vault factory errors

| Error                                                                              | Cause                                                              |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `NotHub(caller)`                                                                   | `newVault` was not called by the Portal.                           |
| `NotGuardian(caller)`                                                              | Guardian-only function called by someone else.                     |
| `ZeroAddress()`                                                                    | `token` or `creator` is zero.                                      |
| `MissingVaultSlot(factory)`, `DuplicateVaultSlot(factory)`, `ZeroVaultSlotBps()`   | Not exactly one `VAULT` slot naming this factory, or a zero share. |
| `UnsupportedQuoteToken(quoteToken)`                                                | `isQuoteTokenSupported` is false for the launch's quote.           |
| `UnsupportedLaunchKind(kind)`                                                      | Not `DIRECT_V2_POOL_TAX`.                                          |
| `UnexpectedDistributionTarget(got, expected)`, `UnexpectedDistributionAmount(got)` | The distribution is not the one the vault serves.                  |
| `InvalidVaultData()`                                                               | `vaultData` is not the exact layout the factory decodes.           |
| `VaultDataNotFound(factory)`                                                       | `_vaultDataFor` found no VAULT slot for the factory.               |

### newVault recipe

1. `onlyHub`; call `_validateLaunch`.
2. Check everything the vault depends on and revert otherwise: decode `vaultData` strictly (reject trailing or truncated bytes and out-of-range values), check the distribution, the slot's bps, the dividend slot.
3. A vault that does not take the reserve calls `_requireNoReserveDistribution`. One that relies on it enforces `d.target == DistributionTarget.VAULT`, `d.amount` exactly what the economics expect (for example `totalSupply × reserveBps / 10000`) and `p.poolToken + d.amount == p.totalSupply`.
4. Deploy deterministically from `token` behind a beacon proxy (`LibClone.deployDeterministicERC1967BeaconProxy(beacon, bytes32(uint256(uint160(token))))`) and initialize in the same call.

Production factories should be registered so their vaults are stamped `official` / `riskLevel` / `category` at launch (NatSpec mentions `VaultLaunch.registerVaultFactory`; done by Flap).

## Vault interface

```solidity
interface IDirectLaunchVault {
    function description() external view returns (string memory);
    function vaultUISchema() external pure returns (VaultUISchema memory);
}
```

- `description()`: dynamic, human-readable current state. MUST disclose every fee, commission and party that receives revenue or reserved tokens, with current figures where useful. Keep it cheap enough for an `eth_call`.
- `vaultUISchema()`: every method a user or keeper calls, with inputs and ERC-20 approvals.
- A vault that receives the reserve also implements `IStrategy.initializeDistribution`. Nothing else is mandatory.

`DirectLaunchVaultBase` (recommended, storage-free, no initializer) provides `onlyHub`, `onlyGuardian`, `_getHub()`, `_getGuardian()` and `_getTokenDockRouter()` (reverts `TokenDockNotConfigured()` if the router is `address(0)`). Errors: `NotHub(address)`, `NotGuardian(address)`, `TokenDockNotConfigured()`.

## Revenue accounting

Revenue arrives in the launch's quote currency:

- Native: the TaxProcessor sends value, which invokes `receive()`.
- ERC-20: the TaxProcessor does a plain `transfer`, then sends a zero-value, empty-calldata "ping" to the vault, which also lands in `receive()`. The ping is failure-tolerant, forwards the dispatcher's gas, and may fire spuriously.

So recognize revenue by balance delta: keep a baseline (`accountedQuote`), treat `balance - accountedQuote` as new revenue, never use `msg.value` or the raw balance, and decrement the baseline on every outflow (forgetting this freezes the vault silently). A wake with no new revenue is a silent no-op. Keep `receive()` light (account, emit, return) and non-reverting; a heavy `receive()` makes the token's tax dispatch fail. Put swaps, buybacks and staking behind separate functions, and add a permissionless `sync()`.

```solidity
uint256 public accountedQuote;

receive() external payable {
    _sync();
}

function sync() external {
    _sync();
}

function _sync() internal {
    uint256 bal = quoteToken == weth ? address(this).balance : IERC20(quoteToken).balanceOf(address(this));
    if (bal <= accountedQuote) return;
    uint256 revenue = bal - accountedQuote;
    accountedQuote = bal;
    _onRevenue(revenue);
}
```

Every payout must do `accountedQuote -= amount` in the same transaction. `SplitVault` lowers the baseline after the transfer so a reentrant `sync()` during an ERC-20 payout is a no-op. `CrowdVault` uses an alternative: revenue = `balance + totalPaid`.

The examples normalize a native launch's quote: the factory takes `weth` in its constructor and passes `weth` as the vault's `quoteToken` when `p.quoteToken == address(0)`; the vault treats `quoteToken == weth` as native.

## Commission

A vault may keep a commission on revenue it receives; whatever it takes must be stated in `description()`. The bonding-curve guide recommends about 0.06% of traded volume at any tax rate:

| Token tax rate | Commission (of revenue received) |
| -------------- | -------------------------------- |
| 1% or less     | 6%                               |
| 2%             | 3%                               |
| 3%             | 2%                               |
| 10%            | 0.6%                             |

```solidity
uint256 fee = taxRateBps <= 100 ? revenue * 600 / 10_000 : revenue * 6 / taxRateBps;
```

`taxRateBps` is read once from the token's `taxRate()` (the higher of buy and sell). A different formula must be justified in the audit.

## Reserved tokens and the Token Dock

To let the vault take the reserve, launch with `distribution.target = VAULT`: the Portal finds the launch's vault and calls `initializeDistribution` on it. In the vault:

- restrict it to the Portal (`onlyHub`) and to `token == taxToken`, and allow it once;
- pull exactly `amount` with `transferFrom(msg.sender, …)` and check the balance change;
- emit `FlapDistributionInitialized`;
- deposit the tokens in the Token Dock through `_getTokenDockRouter()`, and withdraw from it when the mechanism pays out.

```solidity
function initializeDistribution(address token_, uint256 amount, bytes calldata, bytes32) external onlyHub {
    require(token_ == taxToken && !distributionInitialized, "bad distribution");
    distributionInitialized = true;
    uint256 before = IERC20(token_).balanceOf(address(this));
    token_.safeTransferFrom(msg.sender, address(this), amount);
    require(IERC20(token_).balanceOf(address(this)) - before == amount, "short");
    address dock = _getTokenDockRouter();
    token_.safeApprove(dock, amount);
    ITokenDock(dock).deposit(token_, amount);
    emit FlapDistributionInitialized(token_, amount);
}
```

Pay out with `ITokenDock(_getTokenDockRouter()).withdraw(taxToken, amount, recipient);`.

```solidity
interface ITokenDock {
    function deposit(address token, uint256 amount) external;
    function withdraw(address token, uint256 amount, address to) external;
    function balanceOf(address token, address owner) external view returns (uint256);
    function totalReserved(address token) external view returns (uint256);
    function isWhitelisted(address vault, address token) external view returns (bool);
    event FlapTokenDockDeposited(address token, address owner, uint256 amount);
    event FlapTokenDockWithdrawn(address token, address owner, address to, uint256 amount);
}

interface ITokenDockRouter is ITokenDock {
    function dockFor(address vault, address token) external view returns (address);
    function migrate(address vault, address token) external;
    function isFlapToken(address token) external view returns (bool);
}
```

- `deposit` pulls with `transferFrom`, checks the balance delta and credits `msg.sender`. `withdraw` debits `msg.sender` and is never gated.
- A vault only talks to the `TokenDockRouter` and never caches its address. The router deposits into the unlabeled `OpenTokenDock` until the Portal whitelists `(vault, token)` (after audit), then into the labeled `VerifiedTokenDock`, and moves the balance across by itself. `balanceOf` reads both docks. `VerifiedTokenDock.deposit` reverts unless `isWhitelisted(msg.sender, token)`; the open dock always returns true. `FlapTokenDockWhitelisted(address vault, address token)` is emitted by the verified dock; `addToWhitelist` is callable only by the Portal.
- Do not move a reserve into a dock until both docks are excluded from the token's dividends; until then keep it in the vault (the Portal excludes the vault).
- The Portal excludes the vault from the token's dividends, so tokens staked in a vault earn no dividends while staked.
- To hand the reserve to recipients without writing a contract, use `AllocationStrategy` (`launch-parameters.md`).

## Beacon proxy and Guardian

- The factory is immutable; to change it, deploy a new factory (new audit).
- Vaults are upgradeable through a solady `UpgradeableBeacon` owned by the factory, one `LibClone.deployDeterministicERC1967BeaconProxy` per launch keyed by the token address. One beacon upgrade retargets every launched vault.
- The implementation calls `_disableInitializers()` in its constructor and sets all state in `initialize` (`initializer`), re-checking invariants there.
- Give the implementation a `version()` and bump it on each upgrade.
- `upgradeVaultImplementation` is Guardian-only (`onlyGuardian`) with no other upgrade path: no owner, proxy admin, beacon owner, upgrader role, multisig or deployer EOA.
- Every other permissioned vault function must also accept the Guardian, for example `if (msg.sender != creator && msg.sender != _getGuardian()) revert`.

## UI schemas

Shared with bonding curve (`IVaultSchemas.sol`). `vaultDataSchema()` drives the launch form that builds `vaultData`; `vaultUISchema()` drives the vault page. Field types are Solidity ABI types plus `"time"` (timestamp shown as a date) and `"msg.value"` (native amount sent with a write). `decimals` scales numbers for display and input. Write methods can list `approvals` with `tokenType` `"taxToken"` (resolved via `vault.taxToken()`) or `"lpToken"` (via `vault.lpToken()`); the spender is always the vault. `FactoryPolicy.operator` is one of `"eq","neq","gt","gte","lt","lte","in","notIn"`; unknown operators are ignored. Full struct definitions are in `interfaces.md`. A custom UI is strongly recommended in addition to the schemas.

## Checklist

- `newVault` is `onlyHub`, rejects other `launchKind` values and calls `_validateLaunch`.
- `vaultData` is decoded strictly: trailing or missing bytes and out-of-range values revert.
- A vault that does not take the reserve calls `_requireNoReserveDistribution`; one that relies on it checks the exact `distribution`.
- Everything is checked before the vault is deployed, and `newVault` never calls the token.
- One vault per token, deployed deterministically behind a beacon; `upgradeVaultImplementation` is Guardian-only and the factory has no other owner.
- `isQuoteTokenSupported` and `vaultDataSchema` match what `newVault` accepts; `factorySpecVersion` returns `"pl-v1"`.
- The vault initializes once (initializers disabled in its constructor) and re-checks its invariants in `initialize`.
- Revenue is recognized by balance delta, and `receive()` cannot revert.
- Privileged vault functions also accept the Guardian.
- `description()` names every fee and every recipient; `vaultUISchema()` lists every user-facing method and its approvals.
- If the vault takes the reserve, `initializeDistribution` is `onlyHub`, single-use, checks the received balance and deposits into the Token Dock.

## Minimum test scenarios (repo README)

| #   | Scenario                                                           | Assert                                                                           |
| --- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| 1   | Hub calls `newVault`                                               | Vault at the expected address, initialized with the right token / quote / params |
| 2   | Non-Hub calls `newVault`                                           | Reverts (`NotHub`)                                                               |
| 3   | Invalid `vaultData` / unsupported quote / unsupported `launchKind` | `newVault` reverts before deploying                                              |
| 4   | Native revenue via `receive()`                                     | Credited correctly                                                               |
| 5   | ERC-20 revenue + zero-value ping, and a spurious second ping       | Credited once                                                                    |
| 6   | Every outflow                                                      | Baseline decremented; no double counting                                         |
| 7   | Core vault action (for example `claim()`) and its gating           | Expected payout; invalid calls revert                                            |
| 8   | `upgradeVaultImplementation`                                       | Guardian succeeds; everyone else reverts; state survives                         |
| 9   | `initializeDistribution` (if used)                                 | Hub-only; pulls exactly `amount`                                                 |

Use `vm.startPrank(user)` / `vm.stopPrank()` instead of bare `vm.prank(user)` so multi-call helpers do not run as the wrong sender.
