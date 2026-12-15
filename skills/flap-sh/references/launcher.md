# Building a Launcher and Launcher Factory

Source: https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-on-pool-launch (section 1.1), https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-an-indexer (Launcher description), https://github.com/flap-sh/FlapPoolLaunchVaultExample (`src/flap/ILauncher.sol`, `LauncherBase.sol`, `LauncherFactoryBase.sol`, `LauncherHelper.sol`, `LaunchExtensionHelper.sol`, `IVaultSchemas.sol`, README)

## Create a Launcher through the Portal

A Launcher is always created through the Portal, never by calling your factory directly.

```solidity
function newLauncher(address launcherFactory, bytes calldata data) external payable returns (address launcher);
```

| Step        | Detail                                                                                                                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gate        | On BNB Chain mainnet the Portal checks that `launcherFactory` is enabled (`LauncherFactoryNotEnabled` otherwise).                                                                             |
| Call        | `launcherFactory.newLauncher{value: msg.value}(msg.sender, data)`. `data` is your own layout; the Portal never decodes it. `msg.value` is forwarded (deployment, salt lock, initial funding). |
| Checks      | The returned Launcher must be a contract and not already recorded.                                                                                                                            |
| Record      | `launcher → launcherFactory` (`LauncherRecord`). The floor multiplier is not snapshotted; it is read live.                                                                                    |
| Description | Reads the Launcher's `description()` (best effort, at most 200,000 gas and 4,096 bytes).                                                                                                      |
| Event       | `FlapNewLauncherCreated(address launcher, address launcherFactory, address creator, string description)`                                                                                      |

Afterwards users interact with the Launcher. When its condition is met, the Launcher calls `launchTaxTokenV2` from its own address, exactly once. A second launch reverts `LauncherAlreadyLaunched`: deploy a new Launcher for each sale.

```solidity
function getLauncher(address launcher) external view returns (LauncherRecord memory);
function launcherFactoryMultiplier(address factory) external view returns (bool enabled, uint16 multiplierBps);
```

The factory's floor multiplier (0 to 10000 bps, `10000` = no reduction) is agreed during the audit and set on the Portal by Flap; the Portal reads it live at launch.

## Launcher Factory interface

```solidity
interface ILauncherFactory {
    function newLauncher(address creator, bytes calldata data) external payable returns (address launcher);
    function factorySpecVersion() external pure returns (string memory);
    function launcherDataSchema() external pure returns (LauncherDataSchema memory);
    function upgradeVaultImplementation(address newImplementation) external;
}
```

| Function                              | Requirement                                                                                                                                                           |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `newLauncher(creator, data)`          | Portal-only. `creator` is the wallet that called `Portal.newLauncher`. Deploy and initialize the Launcher in one call; return a contract.                             |
| `factorySpecVersion()`                | MUST return `"lf-v1"`.                                                                                                                                                |
| `launcherDataSchema()`                | The layout of `data`, for the creation form (same structs as `vaultDataSchema`).                                                                                      |
| `upgradeVaultImplementation(newImpl)` | Guardian-only. Upgrades every Launcher of this factory (beacon proxies). A factory with immutable Launchers reverts. The name says "Vault" but it upgrades Launchers. |

Build it on `LauncherFactoryBase`: Flap only enables factories that inherit it. The base is storage-free, makes `newLauncher` `onlyHub` (a subclass cannot bypass it), returns `"lf-v1"`, resolves `_getHub()` / `_getGuardian()` per chain from `LaunchVaultAddresses` (both `internal view virtual`), and has errors `NotHub(address caller)` and `NotGuardian(address caller)`. You implement:

| You implement                                                                            | What it does                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_newLauncher(address creator, bytes calldata data) internal returns (address launcher)` | Decode `data`, deploy the Launcher (a beacon proxy is recommended), initialize it with the Portal address, `creator` and the config, and return it. `msg.value` is available. |
| `launcherDataSchema()`                                                                   | Must match the `data` layout `_newLauncher` decodes.                                                                                                                          |
| `upgradeVaultImplementation(impl)`                                                       | `onlyGuardian`; forward to your `UpgradeableBeacon`. The Guardian is the only upgrade path.                                                                                   |

The factory itself is immutable; to change it, deploy a new one and have Flap enable it. The factory computes no multiplier.

Reference factory (repo `MintLauncherFactory`, condensed):

```solidity
contract MintLauncherFactory is LauncherFactoryBase {
    address public immutable hub;
    address public immutable guardian;
    address public immutable beacon;

    constructor(address hub_, address guardian_) {
        hub = hub_;
        guardian = guardian_;
        beacon = address(new UpgradeableBeacon(address(this), address(new MintLauncher())));
    }

    function _getHub() internal view override returns (address) {
        return hub;
    }

    function _getGuardian() internal view override returns (address) {
        return guardian;
    }

    function _newLauncher(address creator, bytes calldata data) internal override returns (address launcher) {
        MintConfig memory config = abi.decode(data, (MintConfig));
        launcher = LibClone.deployDeterministicERC1967BeaconProxy(beacon, config.salt);
        MintLauncher(launcher).initialize{value: msg.value}(hub, creator, config);
    }

    function upgradeVaultImplementation(address newImplementation) external override onlyGuardian {
        UpgradeableBeacon(beacon).upgradeTo(newImplementation);
    }

    function launcherDataSchema() external pure override returns (LauncherDataSchema memory schema) {
        schema.description = "Contribution round: ...";
        schema.isArray = false;
        FieldDescriptor[] memory fields = new FieldDescriptor[](6);
        fields[0] = FieldDescriptor({name: "name", fieldType: "string", description: "Token name", decimals: 0});
        fields[1] = FieldDescriptor({name: "symbol", fieldType: "string", description: "Token symbol", decimals: 0});
        fields[2] = FieldDescriptor({name: "meta", fieldType: "string", description: "Metadata URI", decimals: 0});
        fields[3] = FieldDescriptor({name: "salt", fieldType: "bytes32", description: "CREATE2 salt; vanity-mined so the token address ends in 0x7777", decimals: 0});
        fields[4] = FieldDescriptor({name: "targetRaise", fieldType: "uint256", description: "BNB target that must be reached before the launch (also the pool quote)", decimals: 18});
        fields[5] = FieldDescriptor({name: "saleDuration", fieldType: "uint256", description: "Contribution window in seconds", decimals: 0});
        schema.fields = fields;
    }
}
```

The reference takes `hub_` and `guardian_` as constructor arguments so it runs against any hub (test, fork, local). A production factory normally keeps the base's chain-registry `_getHub()` and `_getGuardian()`. The docs' version of this snippet has a no-argument constructor and passes `_getHub()` to `initialize`.

Strict decoding (repo `CrowdLauncherFactory`): `abi.decode` ignores trailing bytes, so re-encode and compare: `if (keccak256(abi.encode(c)) != keccak256(data)) revert InvalidData();`. Reject rather than default every out-of-range field.

## Default Launcher creation form

Flap builds the default form from `launcherDataSchema()` when `factorySpecVersion()` returns `lf-v1` and the factory has no custom UI binding. On BNB Chain mainnet, Flap must first enable the factory. On a BSC Testnet preview that supports this form, open `/create/launcher?chain=bnb-testnet&factory=<YOUR_FACTORY>`; you can test before Flap enables the factory.

- The schema has fields: Flap shows a form and simulates creation before asking the user to confirm.
- The schema returns an empty `fields` array: Flap shows there are no configuration fields. Use only if the factory accepts empty creation data (`0x`).
- Flap cannot read or use the schema: the page shows the factory address and a link to the guide.

Keep field names unique and in the order `_newLauncher()` decodes them. `description` is the form label. `isArray: false` for one set of inputs, `true` if the factory decodes an array of structs.

| What users see               | `fieldType`                 | `decimals` | What the contract receives                                                                                                   |
| ---------------------------- | --------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Logo upload                  | `image`                     | `0`        | A metadata JSON IPFS CID as a `string`. Flap uploads the logo and puts its reference in the JSON.                            |
| Token details                | `metadata`                  | `0`        | A metadata JSON IPFS CID as a `string`. The form collects a required logo and optional description, website, X and Telegram. |
| Dropdown                     | `select:uint16:1,5,10`      | `0`        | The selected number as a `uint16`. Values must be unique and fit the declared integer type.                                  |
| BNB amount                   | `amount:BNB`                | `18`       | Wei as a `uint256`. Entering `5` gives `5000000000000000000`.                                                                |
| Date and time                | `time`                      | `0`        | Unix seconds as a `uint256`. The picker uses UTC.                                                                            |
| Text, wallet address, toggle | `string`, `address`, `bool` | `0`        | The corresponding Solidity value.                                                                                            |

With `metadata`, the uploaded JSON stores the image CID in `image`, the optional inputs in `description`, `website`, `twitter`, `telegram`, and the connected wallet in `creator`; the factory's `meta` field receives the CID of that JSON (see `ipfs-gateway.md`).

Docs example schema for a BNB raise (return the struct inside `chainSchema` from Solidity; name and symbol are separate fields):

```json
{
  "chainSchema": {
    "description": "Create a BNB raise Launcher",
    "fields": [
      { "name": "name", "fieldType": "string", "description": "Token name", "decimals": 0 },
      { "name": "symbol", "fieldType": "string", "description": "Token symbol", "decimals": 0 },
      { "name": "meta", "fieldType": "metadata", "description": "Token details", "decimals": 0 },
      {
        "name": "maxMintsPerWallet",
        "fieldType": "select:uint16:1,5,10",
        "description": "Maximum mints per wallet",
        "decimals": 0
      },
      {
        "name": "targetRaise",
        "fieldType": "amount:BNB",
        "description": "Raise target",
        "decimals": 18
      },
      { "name": "startsAt", "fieldType": "time", "description": "Start time", "decimals": 0 },
      { "name": "endsAt", "fieldType": "time", "description": "End time", "decimals": 0 },
      {
        "name": "recipient",
        "fieldType": "address",
        "description": "Recipient wallet",
        "decimals": 0
      },
      {
        "name": "allowlistOnly",
        "fieldType": "bool",
        "description": "Allowlisted wallets only",
        "decimals": 0
      }
    ],
    "isArray": false
  }
}
```

Decode that `data` as one struct with member types `string, string, string, uint16, uint256, uint256, uint256, address, bool`, in that order. A creation fee goes in `msg.value`; expose `quoteCreationFee() returns (uint256)` (wei) if you want Flap to fill in the payment. A raise target belongs in `data`. Use a project creation page if Flap cannot prepare a step your factory needs, such as generating a token address (vanity salt) or a project-specific encoded payload.

`FieldDescriptor` NatSpec in the repo lists ABI types (`"string" | "address" | "uint16" | "uint256" | "uint128" | "bool" | "bytes" | "bytes32"`), `"time"` and `"msg.value"`; the `image`, `metadata`, `select:…` and `amount:BNB` types come from the docs' default-form table only.

## Launcher base

`LauncherBase` is optional and storage-free (no initializer; plain contract, clone or beacon proxy all work):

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
    function _launchOnHub(IPortalTypes.CreateTaxTokenParams calldata p, Distribution calldata distribution, IPortalTypes.CreatorBuyParams calldata creatorBuy) internal returns (address token, address pool);
    function _launchOnHub(IPortalTypes.CreateTaxTokenParams calldata p, Distribution calldata distribution, IPortalTypes.CreatorBuyParams calldata creatorBuy, uint256 value) internal returns (address token, address pool);
}
```

- `description()` returns `LauncherHelper.toJson(_description())`.
- `_getHub()` is abstract: return the Portal address you stored at initialization. `_getGuardian()` defaults to `LaunchVaultAddresses.guardian()`.
- The 3-argument `_launchOnHub` forwards `msg.value`; the 4-argument overload sends an explicit `value` (`0` for an ERC-20 quote). Both take `calldata` params; the examples build params in memory and call `IPortal(hub).launchTaxTokenV2{value: ...}(p, dist, creatorBuy)` directly instead.

What the Portal does for a Launcher: records which Launcher launched the token, applies the Launcher factory's floor multiplier read live, lets the Launcher launch exactly once, and lets it through the creation pause while its factory is enabled. A Launcher is not an ERC-20 and holds no launch logic.

## Rules a Launcher must follow

| Rule                                                                                                                                                                                                                                                                                               | Why                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lock the salt from the Launcher (recommended, not required). Call `Portal.lockSalt{value: SALT_LOCK_FEE()}(salt, 0)` from the Launcher, typically in `initialize`, paid from the `msg.value` the factory forwards. A Launcher may skip the lock and let the dev enter the salt in the Launcher UI. | `lockSalt` records `msg.sender` as the locker, and the launch requires `locker == Launcher`. A lock taken by the factory makes the launch revert `FlapSaltLockedByAnotherUser`.                                                                                                                              |
| Send exactly the launch value. Native quote: `msg.value == poolQuote + creatorBuyQuote`. ERC-20 quote: hold the quote, approve the Portal, send `0`.                                                                                                                                               | The Portal rejects any other amount (`IncorrectNativeValue`).                                                                                                                                                                                                                                                |
| Launch once.                                                                                                                                                                                                                                                                                       | `LauncherAlreadyLaunched`.                                                                                                                                                                                                                                                                                   |
| Show the real creator: `(p.extensionID, p.extensionData) = LaunchExtensionHelper.encodeCreator(creator)` with the `creator` stored at creation.                                                                                                                                                    | Otherwise `FlapDirectLaunched.creator` is the Launcher contract. Only a recorded Launcher may use it (`CreatorOverrideUnauthorized`, `ZeroCreatorAddress`). It changes only the event's `creator`; vault resolution, factory permission policy, salt lock and payment still use the Launcher (`msg.sender`). |
| Give the Guardian recovery paths.                                                                                                                                                                                                                                                                  | Use `onlyGuardian` on emergency functions that must stay reachable if the creator's key is lost.                                                                                                                                                                                                             |
| Keep `description()` under 4 KB.                                                                                                                                                                                                                                                                   | The Portal reads at most 4,096 bytes and silently stores `""` past it. The example copy is 0.7 to 1 KB, leaving about 3 KB for `name` and `symbol`; cap those fields if you render more.                                                                                                                     |

In the examples, the factory forwards exactly `SALT_LOCK_FEE()` and `initialize` reverts unless `msg.value == fee` (anything extra would be stuck). The salt must make the predicted token address end in `0x7777`; `lockSalt` rejects any other salt.

`LaunchExtensionHelper` (no imports, copy as is) accepts two encodings:

```solidity
function encodeCreator(address creator) internal pure returns (bytes32 extensionID, bytes memory extensionData);
function encodeCreatorInArray(address creator) internal pure returns (bytes32 extensionID, bytes memory extensionData);
function decodeCreator(bytes32 extensionID, bytes memory extensionData) internal pure returns (bool found, address creator);
```

Single form: `extensionID = keccak256("flap.extension.creator.v1")`, `extensionData = abi.encode(creator)`. Array form: `extensionID = keccak256("flap.extensions.v1")`, `extensionData = abi.encode(Extension[])` with `Extension { bytes32 extensionId; bytes extensionData; }`; the first matching entry wins. Another supported id is `CURVE_AUTH_EXTENSION_ID` (signed `quotePriceUsd` fallback, payload `(uint256 quotePriceUsd, uint256 deadline, bytes signature)`, only consulted when the `(kind, quoteToken)` config is disabled); its id value is not published.

## Launcher description (v1 JSON)

Implement `_description()`; `LauncherBase` renders it with `LauncherHelper.toJson`:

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
```

`quoteToken`: `address(0)` = native. `targetRaise`: 18-decimal fixed point. `poolTokenRatio`: share of the supply going into the pool, `1e18` = 100%. `titleEn`: one line. `summaryEn`: a few sentences on how the launch works.

```json
{
  "v": 1,
  "name": "MyToken",
  "symbol": "MTK",
  "quoteToken": "0x0000000000000000000000000000000000000000",
  "targetRaise": "1000000000000000000",
  "poolTokenRatio": "500000000000000000",
  "titleZh": "募资发射",
  "titleEn": "Contribution round",
  "summaryZh": "…",
  "summaryEn": "BNB is collected until the target is met. …"
}
```

| Key                                            | Meaning                                                                                                                                                                                                   |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v`                                            | Format version `1`, the only JSON number. Bumped only when a key is renamed, removed or redefined; new keys are added without bumping it.                                                                 |
| `name`, `symbol`                               | The token the Launcher will launch. Only these come from users, so only they are escaped (`LibString.escapeJSON`).                                                                                        |
| `quoteToken`                                   | Quote token raised; lowercase `0x` hex; zero address means native BNB.                                                                                                                                    |
| `targetRaise`                                  | Raise target, 1e18 fixed-point decimal string.                                                                                                                                                            |
| `poolTokenRatio`                               | Share of supply into the pool (`1e18` = 100%), decimal string.                                                                                                                                            |
| `titleEn`, `titleZh`, `summaryEn`, `summaryZh` | Developer constants: keep quotes and backslashes out of them. Chinese constants must be `unicode` literals. More languages add a capitalised suffix (`titleJa`, `summaryJa`); readers fall back to `…En`. |

Parsing rules for readers: `""` means no description (not implemented, reverted, malformed or oversized; creation never fails because of it). A non-empty string that is not a JSON object is shown as plain text. Ignore unknown keys and hide keys whose value is `""`. Use `BigInt`, not `Number`, for `targetRaise`. Display only: never use it for gating, accounting or payments. It is not `launcherDataSchema().description`, which is the creation form's help text. `description()` stays callable on the Launcher, possibly newer after a beacon upgrade.

## Launcher as distribution strategy

A Launcher can receive the reserved supply itself: launch with `Distribution{target: EXPLICIT, strategy: address(this), amount: totalSupply - poolToken}` and implement `IStrategy.initializeDistribution` (`onlyHub`, only while launching, once, pull exactly `amount` with `transferFrom`). The Portal approves exactly `amount` and reverts the launch (`AllowanceNotFullyConsumed`) if any allowance is left. See `vault-example.md` (MintLauncher) and `launch-parameters.md`.
