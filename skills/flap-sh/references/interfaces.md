# Pool Launch Interfaces: Exact Signatures

Source: https://github.com/flap-sh/FlapPoolLaunchVaultExample (`src/flap/*.sol`), https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-on-pool-launch, https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-an-indexer

`src/flap/` in the example repo is the only mandated, immutable directory: copy the files you need without renaming or modifying them. Imports use the `src/flap/...` path. Solidity pragma `^0.8.13` (`Distribution.sol`: `^0.8.0`). NatSpec in those files is the normative spec. NatSpec comments are stripped below; meanings are in the other reference files.

## IPortal.sol

```solidity
address constant MAGIC_DIVIDEND_SELF = 0xfEEDFEEDfeEDFEedFEEdFEEDFeEdfEEdFeEdFEEd;
address constant MAGIC_DIVIDEND_COMPUTED = 0xC0Dec0dec0DeC0Dec0dEc0DEC0DEC0DEC0DEC0dE;

interface IPortalTypes {
    enum LaunchKind {
        DIRECT_V2_POOL_TAX
    }

    struct Extension {
        bytes32 extensionId;
        bytes extensionData;
    }

    enum FeeSlotType {
        NONE,
        DEFLATION,
        LP_BPS,
        MARKETING,
        VAULT,
        DIVIDEND
    }

    struct FeeConfig {
        FeeSlotType feeType;
        uint16 bps;
        bytes configData;
    }

    struct FeeConfigMarket {
        address marketingAddress;
    }

    struct FeeConfigVault {
        address vaultFactory;
        bytes vaultData;
    }

    struct FeeConfigDividend {
        address dividendToken;
        uint256 minimumShareBalance;
    }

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

    struct CreatorBuyParams {
        uint256 minOutputAmount;
        bytes permitData;
    }
}

interface IPortal {
    function SALT_LOCK_FEE() external view returns (uint256);
    function lockSalt(bytes32 salt, uint8 kind) external payable;
    function launchTaxTokenV2(
        IPortalTypes.CreateTaxTokenParams calldata p,
        Distribution calldata distribution,
        IPortalTypes.CreatorBuyParams calldata creatorBuy
    ) external payable returns (address token, address pool);
    function newLauncher(address launcherFactory, bytes calldata data) external payable returns (address launcher);
    function getLauncher(address launcher) external view returns (LauncherRecord memory record);
    function getLaunchVault(address token) external view returns (address vault, address vaultFactory);
    function setCreationPaused(bool paused) external;
    function featureFlags() external view returns (uint256);
    function setVaultFactoryMultiplier(address factory, uint16 newMultiplier, bool enabled) external;
    function setLauncherFactoryMultiplier(address factory, uint16 newMultiplier, bool enabled) external;
    function launcherFactoryMultiplier(address factory) external view returns (bool enabled, uint16 multiplierBps);
}
```

`IPortalTypes` is append-only on the Portal side (do not reorder). `setCreationPaused`, `setVaultFactoryMultiplier` and `setLauncherFactoryMultiplier` are Flap-only (`DEFAULT_ADMIN_ROLE`, `MANAGE_ROLE` or `AUDITOR_ROLE`); the fork tests call them by pranking the ProxyAdmin owner to stand in for Flap. Multiplier is `0..10_000` bps (`10_000` = 1x); `enabled` is a separate switch.

## Portal reads and events documented but not in the repo `IPortal`

```solidity
function getLaunchToken(address token) external view returns (LaunchTokenState memory state);
function getLaunchAllocation(address token) external view returns (LaunchAllocationView memory allocation);
function getLaunchVaultInfo(address token) external view returns (LaunchVaultInfo memory info);
function graduationFloorV2(GraduationFloorParams calldata params) external view returns (GraduationFloorResultV2 memory);
function graduationFloorV2ForLauncher(GraduationFloorParams calldata params, address launcher) external view returns (GraduationFloorResultV2 memory);
function launchQuoteConfig(uint8 kind, address quoteToken) external view returns (bool enabled, uint256 quotePriceUsd);

event FlapNewLauncherCreated(address launcher, address launcherFactory, address creator, string description);
event FlapLauncherFactoryMultiplierSet(address factory, uint16 multiplierBps, bool enabled);
event FlapDirectLaunched(address token, uint8 kind, address creator, bytes32 schemaId, bytes data);
event FlapNewVaultCreated(address token, address vault, address vaultFactory, address creator);
event FlapDistributionExecuted(address token, uint8 target, address strategy, uint256 amount);
event FlapSaltLocked(address locker, bytes32 salt, address tokenAddress, uint8 launchKind, uint256 ts);
event FlapSaltUsed(address locker, bytes32 salt, address tokenAddress, uint8 launchKind, uint256 ts);
event FlapTokenGraduated(address token);
event FlapVaultFactoryRegistered(address factory, bool enabled, bool official, uint8 riskLevel);
event FlapAuditReportSubmitted(address indexed taxToken, address indexed auditor, uint8 riskLevel, string ipfsCid);
event FlapVaultWhitelisted(address indexed token, address indexed vault);
event FlapVaultFactoryMultiplierSet(address factory, uint16 multiplierBps, bool enabled);
event FlapLaunchQuoteConfigSet(uint8 indexed kind, address indexed quoteToken, bool enabled, uint256 quotePriceUsd);
event FlapCreationPausedSet(bool paused);
```

Struct layouts (`LaunchTokenState`, `LaunchAllocationView`, `LaunchVaultInfo`, `GraduationFloorParams`, `GraduationFloorResultV2`, `DirectLaunchV2Data`) are in `indexer.md`. `getSaltLock(salt)` returns `(locker, launchKind, isUsed)`; exact types are not published. Token events (`FlapDirectTaxToken`):

```solidity
event FlapTokenBalanceChanged(address from, address to, uint256 value, uint256 fromBalance, uint256 toBalance);
event FlapTaxLiquidationError(bytes reason);
```

## Distribution.sol

```solidity
enum DistributionTarget {
    NONE,
    EXPLICIT,
    VAULT
}

struct Distribution {
    DistributionTarget target;
    address strategy;
    uint128 amount;
    bytes configData;
}
```

## IStrategy.sol

```solidity
interface IStrategy {
    event FlapDistributionInitialized(address token, uint256 amount);
    function initializeDistribution(address token, uint256 amount, bytes calldata configData, bytes32 salt) external;
}
```

## ILauncher.sol

```solidity
struct LauncherRecord {
    address launcherFactory;
}

interface ILauncherFactory {
    function newLauncher(address creator, bytes calldata data) external payable returns (address launcher);
    function factorySpecVersion() external pure returns (string memory);
    function launcherDataSchema() external pure returns (LauncherDataSchema memory);
    function upgradeVaultImplementation(address newImplementation) external;
}

interface ILauncherDescription {
    function description() external view returns (string memory);
}
```

## LauncherHelper.sol

```solidity
struct LauncherDescription {
    string name;
    string symbol;
    address quoteToken;
    uint256 targetRaise;
    uint256 poolTokenRatio;
    string titleZh;
    string titleEn;
    string summaryZh;
    string summaryEn;
}

library LauncherHelper {
    function toJson(LauncherDescription memory d) internal pure returns (string memory);
}
```

Uses `solady/utils/LibString.sol` (`escapeJSON` for `name`/`symbol`, `toHexString`, `toString`).

## LauncherBase.sol and LauncherFactoryBase.sol

```solidity
abstract contract LauncherBase is ILauncherDescription {
    error NotHub(address caller);
    error NotGuardian(address caller);
    modifier onlyHub();
    modifier onlyGuardian();
    function description() external view virtual override returns (string memory);
    function _description() internal view virtual returns (LauncherDescription memory);
    function _getHub() internal view virtual returns (address);
    function _getGuardian() internal view virtual returns (address);
    function _launchOnHub(
        IPortalTypes.CreateTaxTokenParams calldata p,
        Distribution calldata distribution,
        IPortalTypes.CreatorBuyParams calldata creatorBuy
    ) internal returns (address token, address pool);
    function _launchOnHub(
        IPortalTypes.CreateTaxTokenParams calldata p,
        Distribution calldata distribution,
        IPortalTypes.CreatorBuyParams calldata creatorBuy,
        uint256 value
    ) internal returns (address token, address pool);
}

abstract contract LauncherFactoryBase is ILauncherFactory {
    error NotHub(address caller);
    error NotGuardian(address caller);
    modifier onlyHub();
    modifier onlyGuardian();
    function _getHub() internal view virtual returns (address);
    function _getGuardian() internal view virtual returns (address);
    function factorySpecVersion() external pure virtual override returns (string memory);
    function newLauncher(address creator, bytes calldata data) external payable override onlyHub returns (address launcher);
    function launcherDataSchema() external pure virtual override returns (LauncherDataSchema memory);
    function upgradeVaultImplementation(address newImplementation) external virtual override;
    function _newLauncher(address creator, bytes calldata data) internal virtual returns (address launcher);
}
```

## LaunchExtensionHelper.sol

```solidity
library LaunchExtensionHelper {
    struct Extension {
        bytes32 extensionId;
        bytes extensionData;
    }
    bytes32 internal constant CREATOR_EXTENSION_ID = keccak256("flap.extension.creator.v1");
    bytes32 internal constant EXTENSION_ARRAY_ID = keccak256("flap.extensions.v1");
    function creatorExtensionId() internal pure returns (bytes32);
    function extensionArrayId() internal pure returns (bytes32);
    function encodeCreator(address creator) internal pure returns (bytes32 extensionID, bytes memory extensionData);
    function encodeCreatorInArray(address creator) internal pure returns (bytes32 extensionID, bytes memory extensionData);
    function decodeCreator(bytes32 extensionID, bytes memory extensionData) internal pure returns (bool found, address creator);
}
```

## ILaunchVaultSpec.sol

```solidity
interface IDirectLaunchVault {
    function description() external view returns (string memory);
    function vaultUISchema() external pure returns (VaultUISchema memory);
}

interface IDirectLaunchVaultFactory {
    function newVault(address token, address creator, uint8 launchKind, bytes calldata launchParams)
        external
        returns (address vault);
    function isQuoteTokenSupported(address quoteToken) external view returns (bool);
    function factorySpecVersion() external pure returns (string memory);
    function vaultDataSchema() external pure returns (VaultDataSchema memory);
    function tokenCreationPolicies() external view returns (FactoryPolicy[] memory);
    function upgradeVaultImplementation(address newImplementation) external;
}

interface ITokenDock {
    function deposit(address token, uint256 amount) external;
    function withdraw(address token, uint256 amount, address to) external;
    function balanceOf(address token, address owner) external view returns (uint256);
    function totalReserved(address token) external view returns (uint256);
    function isWhitelisted(address vault, address token) external view returns (bool);
    event FlapTokenDockDeposited(address token, address owner, uint256 amount);
    event FlapTokenDockWithdrawn(address token, address owner, address to, uint256 amount);
}

interface ITokenDockCustody {
    function depositFor(address owner, address token, uint256 amount) external;
    function withdrawFor(address owner, address token, uint256 amount, address to) external;
}

interface ITokenDockRouter is ITokenDock {
    function dockFor(address vault, address token) external view returns (address);
    function migrate(address vault, address token) external;
    function isFlapToken(address token) external view returns (bool);
}

interface IVerifiedTokenDock is ITokenDock {
    function addToWhitelist(address vault, address token) external;
    event FlapTokenDockWhitelisted(address vault, address token);
}

interface IVaultFactoryDividend {
    function resolveDividendToken(address predictedToken, address quoteToken, address creator, bytes calldata vaultData)
        external
        view
        returns (address dividendToken);
}
```

`ITokenDockCustody` is callable only by the `TokenDockRouter`; vaults never use it. `addToWhitelist` is callable only by the Direct Launch Portal.

## DirectLaunchVaultBase.sol and DirectLaunchVaultFactoryBase.sol

```solidity
abstract contract DirectLaunchVaultBase is IDirectLaunchVault {
    error NotHub(address caller);
    error NotGuardian(address caller);
    error TokenDockNotConfigured();
    modifier onlyHub();
    modifier onlyGuardian();
    function _getHub() internal view virtual returns (address);
    function _getGuardian() internal view virtual returns (address);
    function _getTokenDockRouter() internal view virtual returns (address dock);
    function description() public view virtual override returns (string memory);
    function vaultUISchema() public pure virtual override returns (VaultUISchema memory);
}

abstract contract DirectLaunchVaultFactoryBase is IDirectLaunchVaultFactory {
    error NotHub(address caller);
    error NotGuardian(address caller);
    error ZeroAddress();
    error MissingVaultSlot(address factory);
    error DuplicateVaultSlot(address factory);
    error ZeroVaultSlotBps();
    error UnsupportedQuoteToken(address quoteToken);
    error UnexpectedDistributionTarget(DistributionTarget got, DistributionTarget expected);
    error UnexpectedDistributionAmount(uint256 got);
    error InvalidVaultData();
    error VaultDataNotFound(address factory);
    error UnsupportedLaunchKind(uint8 launchKind);
    modifier onlyHub();
    modifier onlyGuardian();
    function _getHub() internal view virtual returns (address);
    function _getGuardian() internal view virtual returns (address);
    function newVault(address token, address creator, uint8 launchKind, bytes calldata launchParams)
        external
        virtual
        override
        returns (address vault);
    function isQuoteTokenSupported(address quoteToken) public view virtual override returns (bool);
    function vaultDataSchema() public pure virtual override returns (VaultDataSchema memory);
    function factorySpecVersion() public pure virtual override returns (string memory);
    function tokenCreationPolicies() public view virtual override returns (FactoryPolicy[] memory);
    function upgradeVaultImplementation(address newImplementation) external virtual override;
    function _validateLaunch(address token, address creator, uint8 launchKind, bytes calldata launchParams)
        internal
        view
        returns (IPortalTypes.CreateTaxTokenParams memory p, Distribution memory d, bytes memory vaultData);
    function _requireNoReserveDistribution(Distribution memory d) internal pure;
    function _decodeLaunchParams(uint8 launchKind, bytes calldata launchParams)
        internal
        pure
        returns (IPortalTypes.CreateTaxTokenParams memory p, Distribution memory d);
    function _vaultDataFor(address factory, IPortalTypes.FeeConfig[] memory feeConfigs)
        internal
        pure
        returns (bytes memory vaultData);
}
```

## LaunchVaultAddresses.sol

```solidity
library LaunchVaultAddresses {
    error UnsupportedChain(uint256 chainId);
    function hub() internal view returns (address);
    function guardian() internal view returns (address);
    function verifiedTokenDock() internal view returns (address);
    function openTokenDock() internal view returns (address);
    function tokenDockRouter() internal view returns (address);
}
```

Values per chain are in `contract-addresses.md`.

## IVaultSchemas.sol

```solidity
struct FieldDescriptor {
    string name;
    string fieldType;
    string description;
    uint8 decimals;
}

struct VaultDataSchema {
    string description;
    FieldDescriptor[] fields;
    bool isArray;
}

struct LauncherDataSchema {
    string description;
    FieldDescriptor[] fields;
    bool isArray;
}

struct ApproveAction {
    string tokenType;
    string amountFieldName;
}

struct VaultMethodSchema {
    string name;
    string description;
    FieldDescriptor[] inputs;
    FieldDescriptor[] outputs;
    ApproveAction[] approvals;
    bool isInputArray;
    bool isOutputArray;
    bool isWriteMethod;
}

struct VaultUISchema {
    string vaultType;
    string description;
    VaultMethodSchema[] methods;
}

struct FactoryPolicy {
    string target;
    string operator;
    bytes value;
    string description;
}
```

| Field                                              | Notes                                                                                                                                                                                                                             |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FieldDescriptor.fieldType`                        | ABI type string (`"string"`, `"address"`, `"uint16"`, `"uint256"`, `"uint128"`, `"bool"`, `"bytes"`, `"bytes32"`), or `"time"` (uint256 Unix timestamp, date picker) or `"msg.value"` (native value of a write, not ABI-encoded). |
| `FieldDescriptor.decimals`                         | Input: UI multiplies by 10^decimals before encoding. Output: divides for display. 0 for non-numeric.                                                                                                                              |
| `VaultDataSchema`                                  | UI encodes `abi.encode(tuple)` or `abi.encode(tuple[])` when `isArray`. Empty `fields` + `isArray == false` means `vaultData` is ignored.                                                                                         |
| `ApproveAction.tokenType`                          | `"taxToken"` (via `vault.taxToken()`) or `"lpToken"` (via `vault.lpToken()`); unknown types are ignored. Spender is the vault.                                                                                                    |
| `ApproveAction.amountFieldName`                    | Name of the input field whose scaled value is the approve amount.                                                                                                                                                                 |
| `VaultMethodSchema.isInputArray` / `isOutputArray` | "Add Row" input / table output.                                                                                                                                                                                                   |
| `FactoryPolicy.operator`                           | `"eq","neq","gt","gte","lt","lte","in","notIn"`; unknown ignored. `value` is ABI-encoded (dynamic array for `in`/`notIn`).                                                                                                        |

## IDividend.sol (dividend tracker a tax token deploys)

```solidity
interface IDividend {
    event FlapDividendShareChanged(address indexed taxToken, address indexed user, uint256 newShare, uint256 totalShares);
    event FlapDividendDeposited(address indexed taxToken, uint256 amount, uint256 magnifiedDividendPerShare);
    event FlapDividendDistributed(address indexed taxToken, address user, uint256 amount);
    event FlapDividendAddressExcluded(address indexed taxToken, address addr);
    event FlapDividendAddressUnexcluded(address indexed taxToken, address addr);
    event FlapDividendWithdrawalFailed(address indexed taxToken, address user, uint256 amount);
    event FlapDividendPendingBalanceChanged(address indexed taxToken, address indexed user, uint256 pendingBalance);
    event FlapDividendRewardDebtChanged(address indexed taxToken, address indexed user, uint256 rewardDebt);
    event FlapDividendShareDeferred(address indexed taxToken, address indexed user, uint256 share, address indexed origin);
    event FlapDividendDeferredOriginSet(address indexed taxToken, address indexed origin, bool deferred);
    event FlapDividendKeeperSet(address indexed taxToken, address indexed keeper, bool allowed);
    event FlapDividendReceiverSet(address indexed taxToken, address indexed holder, address indexed receiver, address previousReceiver);
    event FlapDividendTokenUpdated(address indexed taxToken, address indexed oldToken, address indexed newToken);

    function weth() external view returns (address);
    function flapBlackHole() external view returns (address);
    function dividendToken() external view returns (address);
    function taxToken() external view returns (address);
    function getMagnifiedDividendPerShare() external view returns (uint256);
    function userInfo(address user) external view returns (uint256 share, uint256 rewardDebt, uint256 pendingBalance);
    function totalDividendsDistributed() external view returns (uint256);
    function excludedFromDividends(address addr) external view returns (bool);
    function unexcludeAddress(address addr) external;
    function setMinimumShareBalance(uint256 newMin) external;
    function withdrawableDividendOf(address user) external view returns (uint256);
    function accumulativeDividendOf(address user) external view returns (uint256);
    function initialize(address dividendToken_, address taxToken_, uint256 minimumShareBalance_) external;
    function setShare(address user, uint256 share) external;
    function deposit(uint256 amount) external returns (bool success);
    function distributeDividend(address[] calldata users) external returns (uint256 successCount);
    function withdrawDividends() external returns (bool success);
    function withdrawDividendsFor(address user) external returns (bool success);
    function withdrawDividendsFor(address user, bool unwrapWETH) external returns (bool success);
    function withdrawableDividends(address user) external view returns (uint256);
    function excludeAddress(address addr) external;
    function renounceDividends() external;
    function totalShares() external view returns (uint256);
    function minimumShareBalance() external view returns (uint256);
    function withdrawnDividends(address user) external view returns (uint256);
    function emergencyWithdraw(address token, uint256 amount, address to) external;
    function setDividendToken(address newToken) external;
    function setDeferredOrigin(address origin, bool deferred) external;
    function setKeeper(address keeper, bool allowed) external;
    function setDividendReceiver(address holder, address receiver) external;
}
```

A vault can push quote into the token's tracker (`ITaxToken(token).dividendContract()`) by approving it and calling `deposit(amount)`, as `StakeMineVault.flushDividends` does (wrap native to WETH first; skip while `totalShares() == 0`). If `dividendToken == weth`, native ETH is sent on withdraw. `setShare` is callable only by the tax token; `setDividendToken` only by the owner (Portal).
