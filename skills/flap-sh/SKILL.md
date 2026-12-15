---
name: flap-sh
description: Builds on Flap (flap.sh) Pool Launch, the BNB Chain protocol where one launchTaxTokenV2 call creates a tax token, seeds its V2 pool and burns the LP. Covers the Pool Launch Portal 0x000042108465206185A077Edc3F3fd2b49060000, Portal.newLauncher, LauncherBase / LauncherFactoryBase ("lf-v1"), DirectLaunchVaultBase / DirectLaunchVaultFactoryBase ("pl-v1"), fee slots, Distribution and IStrategy reserves, Token Dock, salt lock (7777 suffix), graduation floors, indexer events and FlapPoolLaunchVaultExample (Foundry). Use for Flap Launchers, Pool Launch vaults or indexing Flap tokens.
---

# Flap Pool Launch

Flap has two independent launch protocols. Bonding curve tokens start on Flap's curve and migrate to a DEX (`Portal` / `VaultPortal`). Pool Launch tokens go straight into a DEX V2 pool in one transaction with no curve (Pool Launch `Portal`). A token belongs to exactly one protocol, and contracts written for one do not work on the other. This skill covers Pool Launch, which is in beta on BNB Chain and BNB Chain Testnet.

## Mental model

| Piece                             | Who writes it  | Role                                                                                                                                                                                                                                                 |
| --------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Launcher Factory                  | You            | Deploys one Launcher per launch. Called only by the Portal from `Portal.newLauncher`. Inherits `LauncherFactoryBase`, returns `"lf-v1"`. Audited and enabled once by Flap.                                                                           |
| Launcher                          | You            | Your on-chain launch page (presale, mint, crowdfund, game). Holds all raise state. When its condition is met it calls `launchTaxTokenV2` from its own address, exactly once.                                                                         |
| Pool Launch Portal ("Hub", "DLP") | Flap           | Records Launchers, creates the token, seeds the pool, burns the LP, routes the reserve, calls your vault factory. Never reads Launcher state.                                                                                                        |
| Vault Factory + Vault             | You (optional) | Factory's `newVault` validates the launch and deploys a vault, called by the Portal when a `VAULT` fee slot names it. Vault receives that slot's share of tax revenue and can hold the reserved supply in the Token Dock. Factory returns `"pl-v1"`. |

Lifecycle: `newLauncher(factory, data)` → users fund the Launcher → Launcher calls `launchTaxTokenV2(p, distribution, creatorBuy)` → in one transaction: vault created (if `VAULT` slot), token deployed, pool seeded with `poolToken` + `poolQuote`, LP burned, `totalSupply - poolToken` handed to `distribution`, optional creator first buy, graduation checked → contributors claim, tax flows to fee slots.

## Networks and key addresses

| Contract                          | BNB Chain (56)                                                                              | BNB Chain Testnet (97)                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Pool Launch Portal                | `0x000042108465206185A077Edc3F3fd2b49060000`                                                | `0x000042108465206185A077Edc3F3fd2b49060000`             |
| FlapDirectTaxToken implementation | `0x7777c57ff7dc441c1715b2e36fa581c48B782222`                                                | same                                                     |
| TokenDockRouter                   | `0x000048E888aBf09f690a952E1b386b2D031a0000`                                                | same                                                     |
| OpenTokenDock / VerifiedTokenDock | `0x0000E34C74b9eC7b52F35528249Aa9C4AdE00000` / `0x00004B06D90Df7a39491264744BF187D90Df0000` | same                                                     |
| AllocationStrategy                | `0x000051353ef814E4779B692cb2Bb3A6Cb3710000`                                                | same                                                     |
| TaxTokenHelper                    | `0x53841c73217735F37BC1775538b03b23feFD8346`                                                | `0xD64441e5FcD02D342B8cf6eBA10Ef6E40d0dA90f`             |
| Guardian                          | `0x9e27098dcD8844bcc6287a557E0b4D09C86B8a4b`                                                | `0x00004d58290854c5E9880F4b5B1993c6Ad8b0000` (repo only) |

Never use the bonding curve Portal (`0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0` on BNB Chain) for Pool Launch. All networks and infrastructure: `references/contract-addresses.md`.

## End-to-end flow

1. Copy `src/flap/` from `https://github.com/flap-sh/FlapPoolLaunchVaultExample` unchanged (Foundry, solc `0.8.26`, solady, OpenZeppelin upgradeable).
2. Write the Launcher on `LauncherBase` and its factory on `LauncherFactoryBase` (beacon proxies, Guardian-only upgrade). Optionally a vault pair.
3. Upload token metadata to `https://funcs.flap.sh/api/upload` and use the CID as `meta` (`references/ipfs-gateway.md`). Mine a salt so the token address ends in `7777`.
4. Fork-test against the live Portal on both chains.
5. Deploy with `forge create`, contact Flap for the audit; Flap enables the factory (`setLauncherFactoryMultiplier`) and agrees the floor multiplier.
6. Users create Launchers via `Portal.newLauncher{value: SALT_LOCK_FEE()}(factory, abi.encode(config))` (or `/create/launcher` on flap.sh) and fund them.

## Minimal Launcher (condensed from the repo's MintLauncher)

```solidity
pragma solidity ^0.8.26;

import {Initializable} from "@openzeppelin-contracts-upgradeable/proxy/utils/Initializable.sol";
import {SafeTransferLib} from "solady/utils/SafeTransferLib.sol";
import {IPortalTypes, IPortal} from "src/flap/IPortal.sol";
import {LauncherBase} from "src/flap/LauncherBase.sol";
import {LauncherDescription} from "src/flap/LauncherHelper.sol";
import {LaunchExtensionHelper} from "src/flap/LaunchExtensionHelper.sol";
import {Distribution, DistributionTarget} from "src/flap/Distribution.sol";
import {IStrategy} from "src/flap/IStrategy.sol";

struct RaiseConfig {
    string name;
    string symbol;
    string meta;
    bytes32 salt;
    uint256 targetRaise;
    uint256 saleDuration;
}

contract RaiseLauncher is LauncherBase, Initializable, IStrategy {
    using SafeTransferLib for address;

    uint256 public constant TOTAL_SUPPLY = 1_000_000 ether;
    uint256 public constant POOL_TOKEN = TOTAL_SUPPLY / 2;
    uint256 internal constant RESERVED = TOTAL_SUPPLY - POOL_TOKEN;

    address public hub;
    address public creator;
    RaiseConfig public config;
    uint256 public deadline;
    uint256 public raised;
    bool public launched;
    bool internal launching;
    address public token;
    mapping(address => uint256) public contributions;
    mapping(address => uint256) public claimed;

    constructor() {
        _disableInitializers();
    }

    function initialize(address hub_, address creator_, RaiseConfig calldata c) external payable initializer {
        require(hub_ != address(0) && creator_ != address(0) && c.salt != bytes32(0) && c.targetRaise != 0);
        hub = hub_;
        creator = creator_;
        config = c;
        deadline = block.timestamp + c.saleDuration;
        uint256 fee = IPortal(hub_).SALT_LOCK_FEE();
        require(msg.value == fee);
        IPortal(hub_).lockSalt{value: fee}(c.salt, uint8(IPortalTypes.LaunchKind.DIRECT_V2_POOL_TAX));
    }

    function _getHub() internal view override returns (address) {
        return hub;
    }

    function _description() internal view override returns (LauncherDescription memory d) {
        d.name = config.name;
        d.symbol = config.symbol;
        d.targetRaise = config.targetRaise;
        d.poolTokenRatio = (POOL_TOKEN * 1e18) / TOTAL_SUPPLY;
        d.titleEn = "Contribution round";
        d.summaryEn = "BNB is collected until the target is met; contributors claim 50% of the supply.";
    }

    function contribute() external payable {
        require(!launching && block.timestamp < deadline && msg.value > 0);
        require(raised + msg.value <= config.targetRaise);
        raised += msg.value;
        contributions[msg.sender] += msg.value;
        if (raised == config.targetRaise) _launch();
    }

    function refund() external {
        require(!launched && raised < config.targetRaise && block.timestamp >= deadline);
        uint256 amount = contributions[msg.sender];
        contributions[msg.sender] = 0;
        raised -= amount;
        msg.sender.safeTransferETH(amount);
    }

    function _launch() private {
        IPortalTypes.CreateTaxTokenParams memory p;
        p.name = config.name;
        p.symbol = config.symbol;
        p.meta = config.meta;
        p.totalSupply = TOTAL_SUPPLY;
        p.salt = config.salt;
        p.poolQuote = config.targetRaise;
        p.poolToken = POOL_TOKEN;
        p.buyTaxRate = 300;
        p.sellTaxRate = 500;
        p.taxDuration = 30 days;
        p.antiFarmerDuration = 1 days;
        p.feeConfigs = new IPortalTypes.FeeConfig[](2);
        p.feeConfigs[0] = IPortalTypes.FeeConfig(IPortalTypes.FeeSlotType.DEFLATION, 1000, "");
        p.feeConfigs[1] = IPortalTypes.FeeConfig(IPortalTypes.FeeSlotType.LP_BPS, 9000, "");
        (p.extensionID, p.extensionData) = LaunchExtensionHelper.encodeCreator(creator);
        Distribution memory dist = Distribution(DistributionTarget.EXPLICIT, address(this), uint128(RESERVED), "");
        IPortalTypes.CreatorBuyParams memory noBuy;
        launching = true;
        (token,) = IPortal(hub).launchTaxTokenV2{value: config.targetRaise}(p, dist, noBuy);
        launching = false;
        launched = true;
    }

    function initializeDistribution(address token_, uint256 amount, bytes calldata, bytes32) external override onlyHub {
        require(launching && amount == RESERVED);
        token_.safeTransferFrom(msg.sender, address(this), amount);
        emit FlapDistributionInitialized(token_, amount);
    }

    function claim() external {
        require(launched);
        uint256 entitled = (contributions[msg.sender] * RESERVED) / config.targetRaise;
        uint256 amount = entitled - claimed[msg.sender];
        claimed[msg.sender] = entitled;
        token.safeTransfer(msg.sender, amount);
    }
}
```

The factory (`LauncherFactoryBase`) deploys it with `LibClone.deployDeterministicERC1967BeaconProxy(beacon, config.salt)` and calls `initialize{value: msg.value}(hub, creator, config)`; full factory, schema and strict decoding in `references/launcher.md`. Run the repo tests with `forge test --match-path "test/**/*.fork.t.sol"` after setting `BSC_RPC_URL` / `BSC_TESTNET_RPC_URL`.

## Gotchas

- Mainnet beta: `newLauncher` reverts `LauncherFactoryNotEnabled` until Flap audits and enables your factory; creation is paused for everyone else (`CreationPaused()`). A Launcher passes the pause through its own enabled factory alone. Disabling the factory blocks its existing Launchers too.
- Lock the salt from the Launcher, not the factory: `lockSalt` records `msg.sender` as locker and a factory-held lock reverts the launch (`FlapSaltLockedByAnotherUser`). `SALT_LOCK_FEE()` is 0.01 BNB on BNB Chain, non-refundable; the salt must give a token address ending in `7777`.
- Native quote: `msg.value` must equal `poolQuote + creatorBuyQuote` exactly (`IncorrectNativeValue`). ERC-20 quote: approve the Portal and send 0.
- `totalSupply - poolToken` must be fully distributed in the launch (`ExcessiveRemainder` above 1 token of dust). `NONE` requires `amount == 0`. A strategy must pull its whole approval (`AllowanceNotFullyConsumed`).
- Fee slots: at most 4, each type once, bps sum exactly 10000; `MARKETING` and `VAULT` are mutually exclusive; taxes at most 1000 bps; `antiSniperMode` must be 0; `minimumShareBalance` between 0.001% and 0.1% of supply.
- Creation floor: `poolQuote` in USD must reach `$750 × multiplier × totalSupply / poolToken` (`LaunchLiquidityTooLow`); graduation needs `$1,500 × …` and is decided only in the launch transaction. Preview with `graduationFloorV2ForLauncher`.
- Without `LaunchExtensionHelper.encodeCreator(creator)` the launch event shows the Launcher as creator. Vault factories still see the Launcher as `creator` in `newVault`.
- `description()` is display only, max 4,096 bytes and 200,000 gas, else `""`. Only `name` / `symbol` are escaped.
- Vault factory: `onlyHub` on `newVault` (prevents CREATE2 squatting), never call `token` (no code yet), decode `vaultData` strictly, `isQuoteTokenSupported` must be truthful. Revenue by balance delta; `receive()` must stay light and never revert (ERC-20 revenue arrives as transfer + zero-value ping).
- Reserve in the Token Dock only via `_getTokenDockRouter()`, never cached. Upgrades only through a Guardian-only beacon; every privileged function must also accept the Guardian. Factories are immutable.
- `ILauncherFactory.upgradeVaultImplementation` upgrades Launchers despite its name.

## References

| File                               | Read when                                                                                             |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `references/pool-launch.md`        | Concepts, lifecycle, graduation math, beta access, audit, flap.sh UI pages and Mini Apps.             |
| `references/launcher.md`           | Writing a Launcher or Launcher Factory, default creation form schema, description JSON spec.          |
| `references/launch-parameters.md`  | Filling `CreateTaxTokenParams`, fee slots, `Distribution`, creator buy, salt lock, all launch errors. |
| `references/vault.md`              | Writing a Pool Launch vault and factory, revenue accounting, Token Dock, Guardian, checklist, tests.  |
| `references/indexer.md`            | Indexing events, decoding `FlapDirectLaunched`, Portal and token reads, graduation preview.           |
| `references/interfaces.md`         | Exact Solidity signatures of every `src/flap` file and documented Portal views and events.            |
| `references/vault-example.md`      | Walkthrough of FlapPoolLaunchVaultExample: every example contract, tests, build and deploy commands.  |
| `references/contract-addresses.md` | Every Flap address per network (Pool Launch, bonding curve, infrastructure) and constants.            |
| `references/ipfs-gateway.md`       | Uploading token metadata for `meta`, pinning CIDs, gateway URL.                                       |
| `references/flap-apps.md`          | Building a Flap-hosted Mini App or launchpad on top of Pool Launch.                                   |
