# EVM contracts

Source: https://docs.privacypools.com/protocol/index, /protocol/contracts/pool-vault, /protocol/contracts/entrypoint, /protocol/contracts/keystore, /protocol/contracts/asp-registry, /protocol/contracts/access-control, /protocol/contracts/privacy-pool-relay, /protocol/contracts/relay-swaps, /protocol/contracts/pp-router, /protocol/contracts/pp-yield-token, /protocol/contracts/pp-yield-token-zap, /protocol/contracts/yield-factories, /dev-guide/debugging, monorepo `packages/contracts/src/interfaces/*.sol`, `src/libraries/ProofLibV2.sol`, `src/utils/Constants.sol`, `packages/swaps/contracts/src/IRelaySwaps.sol` (commit `61fac03`, Solidity 0.8.32)

Selectors, event topics and full error lists: [contracts-abi.md](contracts-abi.md). Addresses: [deployments.md](deployments.md).

## Architecture

- User operations (deposit, transact, ragequit) take effect only when their Groth16 proof verifies. Administrative changes are role-gated through one `AccessRouter`. Role holders cannot move user funds.
- Core (UUPS proxies): `PoolVault`, `Entrypoint`, `Keystore`, `ASPRegistry`, plus `AccessRouter`.
- Processors that call `PoolVault.transact` (immutable): `PrivacyPoolRelay`, `RelaySwaps` (package `packages/swaps`), `PPRouter`.
- Yield stack (immutable): `PPYieldToken`, `PPYieldTokenZap`, factories.
- Verifiers: `DepositGroth16Verifier`, `RagequitGroth16Verifier`, 25 `transact_NxM` verifiers (generated in `packages/circuits/build/`), swappable by `UPGRADER_ROLE`.
- Poseidon libraries linked: PoseidonT3 `0x3333333C0A88F9BE4fd23ed0536F9B6c427e3B93`, PoseidonT4 `0x4443338EF595F44e0121df4C21102677B142ECF0`.

## Shared structs

```solidity
struct DepositProof { uint256[2] pA; uint256[2][2] pB; uint256[2] pC; uint256[4] pubSignals; }
struct TransactProof { uint256[2] pA; uint256[2][2] pB; uint256[2] pC; uint256[][] pubSignals; }
struct RagequitProof { uint256[2] pA; uint256[2][2] pB; uint256[2] pC; uint256[7] pubSignals; }
struct TransactParams { address processor; bytes data; }
struct NoteData { bytes32 hint; bytes data; }
struct AssetConfig { bool enabled; uint256 minAmount; uint256 vettingFeeBPS; uint256 maxRelayFee; }
struct PayoutRouting { address recipient; address feeRecipient; uint256 feeAmount; uint256 nativeGas; }
struct Announcement { uint256 schemeId; address stealthAddress; bytes ephemeralPubKey; bytes metadata; }
struct AssociationSetData { uint256 root; bytes ipfsCID; }
struct Verifier { address addr; bytes4 selector; }
struct VerifierConfig { uint8 n; uint8 m; Verifier verifier; }
```

Proof signal layouts: deposit `[outputCommitment, tokenId, value, context]`; transact `[nullifierHashes[], outputCommitments[], [stateRoot], [keyRegistryRoot], [associationSetRoot], [amountOut], [tokenIdOut], [context]]`; ragequit `[nullifierHash, commitment, keystoreRoot, ownerAddress, value, tokenId, label]`. Token ids above 160 bits revert `ProofLib_TokenIdNotCanonical(uint256)`.

Constants: `NATIVE_ASSET` `0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE`, `AUTH_TYPE_DIRECT_KEY` 0, `COMMITMENT_LEAF_TAG`, `NULLIFIER_LEAF_TAG` (values in [contracts-abi.md](contracts-abi.md#role-constants)).

## PoolVault

```solidity
function deposit(ProofLibV2.DepositProof calldata _proof, NoteData calldata _noteData) external payable;
function transact(ProofLibV2.TransactProof calldata _proof, TransactParams calldata _transactParams, NoteData[] calldata _noteData) external;
function ragequit(ProofLibV2.RagequitProof calldata _proof) external;
function commitments(uint256 _commitmentHash) external view returns (uint256 _createdAt);
function spentNullifiers(uint256 _nullifierHash) external view returns (uint256 _spentAt);
function roots(uint256) external view returns (uint256);
function currentRootIndex() external view returns (uint32);
function isKnownRoot(uint256) external view returns (bool);
function rootHistorySize() external view returns (uint32);
function verifiers(bytes32 _key) external view returns (Verifier memory _verifier);
function aspRegistry() external view returns (IASPRegistry);
function keystore() external view returns (IKeystore);
function depositVerifier() external view returns (IDepositVerifier);
function ragequitVerifier() external view returns (IRagequitVerifier);
function maxStateTreeSize() external view returns (uint256);
function paused() external view returns (bool);
```

- `deposit` is gated by `DEPOSITOR_ROLE` (held by the Entrypoint); emits `Deposited` and one `Note` (empty `data = "0x"` when no discovery data).
- `transact`: permissionless but requires `transactParams.processor == msg.sender` (`PoolVault_InvalidProcessor`) and proof `context == keccak256(transactParams, noteData)` mod field (`PoolVault_ProofContextMismatch`); state root in the 16-root buffer, keystore root via `Keystore.isKnownRoot`, ASP root equal to `latestASPRoot()` (`PoolVault_InvalidASPRoot`; the ABI also has `PoolVault_UnknownStateRoot` and `PoolVault_UnknownKeystoreRoot`); dispatches to the `(N, M)` verifier; marks nullifiers spent; inserts commitments; pays `amountOut` of `tokenIdOut` to `msg.sender`. Pure transfer must have `tokenIdOut == address(0)` (`PoolVault_TokenIdMustBeZeroOnInternalTransfer`). Pausable. One `Note` event per published `noteData` entry; out-of-band outputs publish none.
- `ragequit`: `require(msg.sender == _proof.ownerAddress())`; checks the keystore root, never the ASP root; no `whenNotPaused` guard; commitment existence checked through `commitments` (related ABI errors: `PoolVault_CommitmentNotFound`, `PoolVault_ZeroValueRagequit`, `PoolVault_InvalidRagequitProof`).
- No `stateRoot()` getter: latest root is `roots(currentRootIndex())`.

Events:

```solidity
event Note(bytes32 indexed hint, bytes data);
event Transacted(uint256[] outputCommitments, uint256[] nullifierHashes, address indexed asset, uint256 withdrawnValue, address indexed caller);
event Ragequit(address indexed ragequitter, address indexed asset, uint256 value, uint256 commitment, uint256 nullifierHash, uint256 label);
event Deposited(uint256 outputCommitment, address indexed asset, uint256 depositedValue, address indexed caller);
```

`Note.hint` is random for discoverable notes, the request `tag` for payment requests. `data` is ephemeral X25519 pubkey followed by ciphertext.

## Entrypoint

```solidity
function deposit(ProofLibV2.DepositProof calldata _proof, IPoolVault.NoteData calldata _noteData, bytes calldata _aspCiphertext) external payable;
function assets(address _asset) external view returns (AssetConfig memory _config);
function poolVault() external view returns (IPoolVault _poolVault);
function setAssetConfiguration(address _asset, AssetConfig calldata _config) external;
function setPoolVault(IPoolVault _poolVault) external;
function sweep(address _asset, address _recipient) external;
event Deposited(address indexed _asset, address indexed _depositor, uint256 _value, uint256 _fee);
event AssetConfigurationSet(address indexed _asset, AssetConfig _config);
```

Validates asset config, pulls funds (ERC-20 `transferFrom` of value plus vetting fee, or native `msg.value`), keeps the vetting fee, calls `PoolVault.deposit`, then `aspRegistry().registerLabel(_aspCiphertext)` when the ciphertext is non-empty. Errors: `Entrypoint_AssetNotEnabled`, `Entrypoint_BelowMinAmount`, `Entrypoint_InvalidETHAmount`, `Entrypoint_UnexpectedETHAmount`. Roles: `ENTRYPOINT_MANAGER_ROLE` (asset config, `sweep`), `UPGRADER_ROLE` (`setPoolVault`, upgrades). Not pausable.

## Keystore

```solidity
function setAuthPolicy(uint256 _authDigest, uint256 _nullifyingKeyHash) external;
function setAuthPolicyWithSig(address _account, uint256 _authDigest, uint256 _nullifyingKeyHash, uint256 _deadline, bytes calldata _signature) external;
function updateAuthPolicy(uint256 _oldAuthDigest, uint256 _updatedAuthDigest, uint256[] calldata _siblingNodes) external;
function setViewingKey(bytes32 _viewingKey) external;
function viewingKeys(address _account) external view returns (bytes32 _viewingKey);
function nullifyingKeys(address _account) external view returns (uint256 _nullifyingKeyHash);
function currentRoot() external view returns (uint256 _root);
function previousRoots(uint256 _root) external view returns (uint256 _validUntil);
function isKnownRoot(uint256 _root) external view returns (bool _isKnown);
function keystoreRootLiveness() external view returns (uint256 _liveness);
function maxKeystoreTreeSize() external view returns (uint256 _maxSize);
function SET_AUTH_POLICY_TYPEHASH() external view returns (bytes32 _typeHash);
event AuthPolicySet(address indexed _account, uint256 _nullifyingKeyHash, uint256 _authDigest);
event AuthPolicyUpdated(address indexed _account, uint256 _oldAuthDigest, uint256 _authDigest);
event ViewingKeySet(address indexed _account, bytes32 _oldViewingKey, bytes32 _newViewingKey);
event RootSuperseded(uint256 indexed _oldRoot, uint256 indexed _newRoot, uint256 _oldRootValidUntil);
```

- `setAuthPolicy` is one-shot per account (`Keystore_AuthPolicyAlreadySet`); leaf `Poseidon(account, nullifyingKeyHash, authDigest)` with `authDigest = Poseidon(AUTH_TYPE_DIRECT_KEY, privateRevocableKey)`.
- `setAuthPolicyWithSig`: anyone submits; EIP-712 `SetAuthPolicy(account, authDigest, nullifyingKeyHash, deadline)` under the `PrivacyPoolsKeystore` v1 domain, checked with `SignatureChecker` (ERC-1271 accounts such as Safes work); `Keystore_SignatureExpired` past the deadline; no nonce needed.
- `updateAuthPolicy` rotates `authDigest` in place, keeping the nullifying-key hash; no revocable-key index is stored on-chain.
- `setViewingKey` is permissionless and repeatable; `bytes32(0)` disables. Viewing key is 32-byte X25519.
- Superseded roots remain valid for `keystoreRootLiveness` (1200 s deployed). Tree capped at `maxKeystoreTreeSize` (2^18). Admin setters gated by `UPGRADER_ROLE`.

## ASPRegistry

```solidity
function updateASPRoot(uint256 _aspRoot, bytes calldata _ipfsCID) external;
function registerLabel(bytes calldata _ciphertext) external;
function associationSets(uint256 _index) external view returns (AssociationSetData memory _data);
function latestASPRoot() external view returns (uint256 _root);
function latestIPFSCID() external view returns (bytes memory _ipfsCID);
event ASPRootUpdated(uint256 indexed _root, bytes _ipfsCID);
event LabelRegistered(bytes _ciphertext);
```

`updateASPRoot` is `POSTMAN_ROLE`-gated; `registerLabel` is permissionless. `latestASPRoot()` reverts `ASPRegistry_EmptyAssociationSet` before the first root. Append-only history; only the latest root spends.

## AccessRouter and roles

Two-tier admin: `DEFAULT_ADMIN_ROLE` (slow governance, intended for a timelocked Canon Guard Safe; administers `OPS_ADMIN_ROLE` and non-delegated roles) and `OPS_ADMIN_ROLE` (fast multisig; cannot be delegated admin roles, `AccessRouter_AdminRoleEscalation`). Every contract checks roles through `checkAccess(ROLE)` against the router.

| Role                            | Gates                                                                                                                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DEPOSITOR_ROLE`                | `PoolVault.deposit` (held by the Entrypoint)                                                                                                                                                                                         |
| `PAUSER_ROLE` / `UNPAUSER_ROLE` | `PoolVault.pause` / `unpause` (deposits and transacts)                                                                                                                                                                               |
| `UPGRADER_ROLE`                 | UUPS upgrades; `PoolVault.setAspRegistry`, `setKeystore`, `setRagequitVerifier`, `setDepositVerifier`, `setMaxStateTreeSize`, `setVerifier`; `Keystore.setKeystoreRootLiveness`, `setMaxKeystoreTreeSize`; `Entrypoint.setPoolVault` |
| `ENTRYPOINT_MANAGER_ROLE`       | `Entrypoint.setAssetConfiguration`, `sweep`                                                                                                                                                                                          |
| `POSTMAN_ROLE`                  | `ASPRegistry.updateASPRoot`                                                                                                                                                                                                          |

## PrivacyPoolRelay

```solidity
function relay(ProofLibV2.TransactProof calldata _proof, IPoolVault.TransactParams calldata _transactParams, IPoolVault.NoteData[] calldata _noteData) external payable;
function relayBatch(ProofLibV2.TransactProof[] calldata _proofs, IPoolVault.TransactParams[] calldata _transactParams, IPoolVault.NoteData[][] calldata _noteData) external payable;
function registerAndRelay(address _account, uint256 _authDigest, uint256 _nullifyingKeyHash, uint256 _deadline, bytes calldata _signature, ProofLibV2.TransactProof calldata _proof, IPoolVault.TransactParams calldata _transactParams, IPoolVault.NoteData[] calldata _noteData) external payable;
function relayAndAnnounce(ProofLibV2.TransactProof calldata _proof, IPoolVault.TransactParams calldata _transactParams, IPoolVault.NoteData[] calldata _noteData, Announcement calldata _announcement) external payable;
function POOL() external view returns (IPoolVault);
function ANNOUNCER() external view returns (IERC5564Announcer);
function ENTRYPOINT() external view returns (IEntrypoint);
function MAX_BATCH() external pure returns (uint256);
event Relayed(address indexed _asset, address indexed _recipient, uint256 _recipientAmount, address indexed _feeRecipient, uint256 _fee, uint256 _gasFunding);
event RelayedBatch(address indexed _asset, address indexed _recipient, uint256 _recipientAmount, address indexed _feeRecipient, uint256 _fee, uint256 _gasFunding, uint256 _count);
```

- `relay`: `amountOut > 0` (`PrivacyPoolRelay_ZeroWithdrawal`), `msg.value == nativeGas` (`PrivacyPoolRelay_NativeGasMismatch`), decodes `PayoutRouting` from `transactParams.data`, non-zero recipient, `feeAmount <= maxRelayFee` (0 = no cap) and `<= amountOut`, calls `transact`, pays fee (zero `feeRecipient` means `msg.sender`) and the rest to the recipient. ERC-20: recipient gets tokens plus `msg.value` as ETH; native: `recipientAmount + msg.value`.
- `registerAndRelay`: registers `account` via `setAuthPolicyWithSig` on `POOL.keystore()` unless it already has exactly that `nullifyingKeyHash`, then relays.
- `relayAndAnnounce`: requires `announcement.stealthAddress == recipient` (`PrivacyPoolRelay_AnnouncementRecipientMismatch`), relays, then `ANNOUNCER.announce(...)`.
- `relayBatch`: `1 <= n <= MAX_BATCH`, equal lengths, same asset, recipient and raw `feeRecipient` across items, `msg.value == Σ nativeGas`, one distribution of `Σ amountOut − Σ fee`. Constructor requires `MAX_BATCH < POOL.rootHistorySize()`.
- `receive()` accepts ETH from the pool only. Sepolia V9 relay exposes `relay` only.

## RelaySwaps (`packages/swaps`)

```solidity
struct DustRescue { uint256 chainId; address tokenId; bool isCanonical; bytes spendingPubKey; bytes viewingPubKey; }
struct SwapRouting {
    address swapTarget;
    address approvalAddress;
    address outputToken;
    address recipient;
    address feeRecipient;
    address fallbackAddress;
    address dustRecipient;
    uint256 feeAmount;
    uint256 minOutputAmount;
    uint256 nativeGas;
    uint256 swapValue;
    uint256 gasSwapMaxInput;
    bytes gasSwapCalldata;
    bytes swapCalldata;
    DustRescue dustRescue;
}
```

`execute(proof, transactParams, noteData)` and `executeUnwrapped(proof, transactParams, noteData, zap)`: decode `SwapRouting` (proof-bound), require allowlisted `swapTarget` and `approvalAddress` (`approvedRouters`), `msg.value == nativeGas`, zero recipient forbids `nativeGas` / `minOutputAmount`, named recipient needs `minOutputAmount > 0`, fee within `maxRelayFee` and `amountOut`; call `transact`; optional zap unwrap; pay fee; optional B2 gas swap (`swapValue`); run the swap; check recipient balance delta ≥ `minOutputAmount`; forward `nativeGas`; sweep dust by balance deltas. Owner functions: `approveRouter`, `removeRouter`, `approveZap`, `removeZap`, `approvedZapList`, `rescue`, `changeOwnership`; `renounceOwnership` reverts. `ROUTING_TYPEHASH()` lets clients assert the struct layout (`RelaySwapsLayoutMismatch`).

## Yield contracts

- `PPRouter`: `depositExactShares(proof, noteData, aspCiphertext, maxUnderlyingIn) returns (underlyingIn)`, `depositExactSharesNative(proof, noteData, aspCiphertext)` (payable, native mode), `withdrawToUnderlying(proof, transactParams, noteData, minUnderlyingOut) returns (toRecipient, fee)` (requires `processor == address(this)`, non-zero recipient, waives a fee that redeems to zero), `quote(value) returns (underlyingNeeded, total)`, `quoteWithdraw(shares)`, `skim()`, immutables `VAULT`, `UNDERLYING`, `A_TOKEN`, `ZAP`, `ENTRYPOINT`, `POOL_VAULT`, `DUST_RECIPIENT`, `NATIVE_MODE`, `POOL`. Errors `PPRouter_SlippageExceeded(required, max)`, `PPRouter_BelowMinUnderlying(out, min)`, `PPRouter_InvalidProcessor`, `PPRouter_AssetMismatch(address)`, `PPRouter_ZeroRecipient`, and others.
- `PPYieldToken`: ERC-4626 over an Aave aToken; 18-decimal shares (`_decimalsOffset = 18 - assetDecimals`); `totalAssets()` = live aToken balance minus fees; `feeBps` ≤ `MAX_FEE_BPS` 2000 on yield only, checkpointed lazily, never retroactive; owner can `setFeeBps`, `claimFees`, `setRewardsController`, `claimRewards`, `pause` (blocks deposit and mint only), `rescueToken` (not the backing asset); `renounceOwnership` reverts.
- `PPYieldTokenZap`: `depositUnderlying(amount, receiver)`, `buyFixedYieldToken(shares, receiver, maxUnderlyingIn)` (`previewMint + 2`), `redeemToUnderlying(shares, receiver)`, `quoteBuy(shares)`; balance-delta accounting; the only Aave touchpoint.
- Factories: `PPYieldTokenFactory.createWrapper(aToken, feeBps, admin, name, symbol, seedAssets)` (dead shares to `0xdEaD`), `PPYieldTokenZapFactory.createZap(vault)`, `PPRouterFactory.createRouter(vault, zap)` / `createRouterNative(vault, zap)`; all bound to one Aave pool (`IAToken(aToken).POOL() == POOL`); `renounceOwnership` reverts.

## Decoding reverts

```bash
cast sig "PoolVault_NullifierAlreadySpent()"
for E in PoolVault_NullifierAlreadySpent PoolVault_InvalidProcessor PoolVault_InvalidTransactProof PoolVault_ProofContextMismatch; do
    echo "$E:" $(cast sig "${E}()")
done
```

Common selectors: `PoolVault_NullifierAlreadySpent()` `0x66f527f1`, `PoolVault_InvalidTransactProof()` `0x7c9a7f95`, `PoolVault_InvalidProcessor()` `0xbf5488bb`, `PoolVault_ProofContextMismatch()` `0x59dfbba8`, `PoolVault_InvalidASPRoot()` `0xbc158616`, `PoolVault_UnknownStateRoot()` `0xaece4b7d`, `PoolVault_UnknownKeystoreRoot()` `0x67837531`, `PoolVault_InvalidDepositProof()` `0x08bf478d`, `Entrypoint_AssetNotEnabled()` `0xa725f4dd`, `Entrypoint_BelowMinAmount()` `0x1be82a3e`, `ASPRegistry_EmptyAssociationSet()` `0xb89692d7`, `PrivacyPoolRelay_FeeExceedsMax()` `0x126501fa`, `Keystore_AuthPolicyAlreadySet()` `0x70d48a55`.

## Build and test

```bash
cd packages/contracts
pnpm build
pnpm test
pnpm test:unit
pnpm test:integration
pnpm coverage
forge test --match-test Transact -vvv
```

`foundry.toml` has `ffi = true` (integration tests generate real proofs via Node). Verifier `.sol` files come from `packages/circuits/build/` through Git LFS (remapping `verifiers/`). Deploy: `pnpm deploy:sepolia` / `pnpm deploy:mainnet` (`forge script Deploy` with the PoseidonT3/T4 libraries linked). Scripts: `Deploy.s.sol`, `DeployStaging.s.sol`, `RotateVerifiers.s.sol`, `RedeployTransactVerifiers.s.sol`, `VerifyDeployment.s.sol`, yield deploy scripts.
