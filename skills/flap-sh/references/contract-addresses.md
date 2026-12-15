# Flap Deployed Contract Addresses

Source: https://docs.flap.sh/en/flap/v2/developers/deployed-contract-addresses, https://github.com/flap-sh/FlapPoolLaunchVaultExample (`src/flap/LaunchVaultAddresses.sol`, `test/ForkAddresses.sol`, `README.md`)

The bonding curve `Portal` and the Pool Launch `Portal` are two different contracts. A token launched through one is not known to the other. Always use the Portal of the protocol the token belongs to. The repo calls the Pool Launch Portal the "Direct Launch Portal" (DLP) or the "Hub".

## Pool Launch protocol

Live on BNB Chain and BNB Chain Testnet, at the same addresses on both (except `TaxTokenHelper`).

| Name                              | BNB Chain                                    | BNB Chain Testnet                            |
| --------------------------------- | -------------------------------------------- | -------------------------------------------- |
| Portal (Pool Launch)              | `0x000042108465206185A077Edc3F3fd2b49060000` | `0x000042108465206185A077Edc3F3fd2b49060000` |
| FlapDirectTaxToken implementation | `0x7777c57ff7dc441c1715b2e36fa581c48B782222` | `0x7777c57ff7dc441c1715b2e36fa581c48B782222` |
| TaxTokenHelper                    | `0x53841c73217735F37BC1775538b03b23feFD8346` | `0xD64441e5FcD02D342B8cf6eBA10Ef6E40d0dA90f` |
| AllocationStrategy                | `0x000051353ef814E4779B692cb2Bb3A6Cb3710000` | `0x000051353ef814E4779B692cb2Bb3A6Cb3710000` |
| TokenDockRouter                   | `0x000048E888aBf09f690a952E1b386b2D031a0000` | `0x000048E888aBf09f690a952E1b386b2D031a0000` |
| OpenTokenDock                     | `0x0000E34C74b9eC7b52F35528249Aa9C4AdE00000` | `0x0000E34C74b9eC7b52F35528249Aa9C4AdE00000` |
| VerifiedTokenDock                 | `0x00004B06D90Df7a39491264744BF187D90Df0000` | `0x00004B06D90Df7a39491264744BF187D90Df0000` |

### Extra addresses from the example repo only

These appear in `LaunchVaultAddresses.sol` / `ForkAddresses.sol`, not on the docs address page.

| Name                                         | BNB Chain (56)                               | BNB Testnet (97)                             |
| -------------------------------------------- | -------------------------------------------- | -------------------------------------------- |
| Guardian (`LaunchVaultAddresses.guardian()`) | `0x9e27098dcD8844bcc6287a557E0b4D09C86B8a4b` | `0x00004d58290854c5E9880F4b5B1993c6Ad8b0000` |
| Portal ProxyAdmin                            | `0x0000Ed588dfc01749C20bA69b5f8c77d706E0000` | `0x0000Ed588dfc01749C20bA69b5f8c77d706E0000` |
| WBNB                                         | `0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c` | `0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd` |
| V2 router (used by fork tests)               | `0x10ED43C718714eb63d5aA57B78B54704E256024E` | `0xc9D63ddCB9549578057EAB6A83a543DdFEE2b8c3` |

`LaunchVaultAddresses` per chain:

| Getter                | BNB Chain (56)                               | BNB Testnet (97)                             | Robinhood (4663)                             |
| --------------------- | -------------------------------------------- | -------------------------------------------- | -------------------------------------------- |
| `hub()`               | `0x000042108465206185A077Edc3F3fd2b49060000` | `0x000042108465206185A077Edc3F3fd2b49060000` | TBD, reverts `UnsupportedChain`              |
| `guardian()`          | `0x9e27098dcD8844bcc6287a557E0b4D09C86B8a4b` | `0x00004d58290854c5E9880F4b5B1993c6Ad8b0000` | `0x00004d58290854c5E9880F4b5B1993c6Ad8b0000` |
| `verifiedTokenDock()` | `0x00004B06D90Df7a39491264744BF187D90Df0000` | same                                         | TBD, reverts                                 |
| `openTokenDock()`     | `0x0000E34C74b9eC7b52F35528249Aa9C4AdE00000` | same                                         | TBD, reverts                                 |
| `tokenDockRouter()`   | `0x000048E888aBf09f690a952E1b386b2D031a0000` | same                                         | TBD, reverts                                 |

`guardian()` returns `0x9e27098dcD8844bcc6287a557E0b4D09C86B8a4b` on chain 56 and `0x00004d58290854c5E9880F4b5B1993c6Ad8b0000` on every other chain. Every other getter reverts `UnsupportedChain(chainId)` outside chains 56 and 97. The docks and router are deployed deterministically (same salt and initcode, same address on every chain sharing the dock logic) and each dock getter returns a TransparentUpgradeableProxy address.

Token address rule: a Pool Launch token is `CREATE2(impl, salt, portal)` with impl `0x7777c57ff7dc441c1715b2e36fa581c48B782222`, and its address must end in `7777`.

## Bonding curve protocol

`Portal` launches tokens on the bonding curve and runs their trading until DEX migration. `VaultPortal` launches a tax token together with its vault.

### BNB Chain

| Name                   | Address                                      | Notes                     |
| ---------------------- | -------------------------------------------- | ------------------------- |
| Portal                 | `0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0` | v5.23.1                   |
| VaultPortal            | `0x90497450f2a706f1951b5bdda52B4E5d16f34C06` |                           |
| Standard Token Impl    | `0x8b4329947e34b6d56d71a3385cac122bade7d78d` | Vanity suffix: 8888       |
| Standard Token V3 Impl | `0x88881b6f03090462a969eC7f48385744Eeb63333` | Vanity suffix: 8888       |
| Tax Token V3 Impl      | `0x024f18294970B5c76c0691b87f138A0317156422` | Vanity suffix: 7777       |
| Tax Token Helper       | `0x53841c73217735F37BC1775538b03b23feFD8346` |                           |
| SwapRegistry           | `0x644A8f560138418bAD4EdEFC7c17878a3c2fBEB6` | Dividend-token swap paths |

### Robinhood Chain

| Name                | Address                                      | Notes               |
| ------------------- | -------------------------------------------- | ------------------- |
| Portal              | `0x26605f322f7fF986f381bB9A6e3f5DAb0bEaEb09` | v5.23.1             |
| VaultPortal         | `0xe9F7AB7DE8FB8756acbB6a1cd13316a43308197B` |                     |
| Standard Token Impl | `0x88882688a067FE97E11C2185b996286e53132222` | Vanity suffix: 8888 |
| Tax Token V3 Impl   | `0x7777C8743C88B3aff3cf262135beF2c8b2e83333` | Vanity suffix: 7777 |
| Tax Token Helper    | `0xb10bD2672aE63735d677164A54B573a016f0203C` |                     |

### Base

| Name              | Address                                      | Notes               |
| ----------------- | -------------------------------------------- | ------------------- |
| Portal            | `0x0000BC1c4fD15Dd79029AF8F5d77D68ae4490000` | v5.23.1             |
| VaultPortal       | `0x00003877386745d059d92fa39159595BdaBF0000` |                     |
| Tax Token V3 Impl | `0x777782e7EbB89802E2379E5fFcF7336538f43333` | Vanity suffix: 7777 |
| Tax Token Helper  | `0x0000fdc1C95d399ef5aAe461216b3628C6020000` |                     |

### X Layer

| Name                | Address                                      | Notes               |
| ------------------- | -------------------------------------------- | ------------------- |
| Portal              | `0xb30D8c4216E1f21F27444D2FfAee3ad577808678` | v5.23.1             |
| VaultPortal         | `0x00003877386745d059d92fa39159595BdaBF0000` |                     |
| Standard Token Impl | `0x12Dc83157Bf1cfCB8Db5952b3ba5bb56Cc38f8C9` | Vanity suffix: 1111 |
| Tax Token V3 Impl   | `0x777782e7EbB89802E2379E5fFcF7336538f43333` | Vanity suffix: 7777 |
| Tax Token Helper    | `0x0000fdc1C95d399ef5aAe461216b3628C6020000` |                     |

### Monad

| Name                | Address                                      | Notes               |
| ------------------- | -------------------------------------------- | ------------------- |
| Portal              | `0x30e8ee7b5881bf2E158A0514f2150aabe2c68b23` | v5.1.2              |
| VaultPortal         | `0x00003877386745d059d92fa39159595BdaBF0000` |                     |
| Standard Token Impl | `0xB88189aA1162850D75A1c1e16F837b7979994184` | Vanity suffix: 8888 |
| Tax Token V3 Impl   | `0x777782e7EbB89802E2379E5fFcF7336538f43333` | Vanity suffix: 1111 |
| Tax Token Helper    | `0x0000fdc1C95d399ef5aAe461216b3628C6020000` |                     |

### Toshimart

| Name                | Address                                      | Notes               |
| ------------------- | -------------------------------------------- | ------------------- |
| Portal              | `0x1ea172Fb88C24DFC21Ff6Fa38762511C123bA948` | v4.11.0             |
| Standard Token Impl | `0xF3c514E04f83166E80718f29f0d34F206be40A0A` | Vanity suffix: 8453 |

### Muffun

| Name                | Address                                      | Notes               |
| ------------------- | -------------------------------------------- | ------------------- |
| Portal              | `0x4267F317adee7C6478a5EE92985c2BD5D855E274` | v4.13.2             |
| Standard Token Impl | `0x2a770E952bB2700393238199B5889013693A8271` | Vanity suffix: 8888 |

### BNB Chain Testnet

| Name                | Address                                      | Notes                     |
| ------------------- | -------------------------------------------- | ------------------------- |
| Portal              | `0x5bEacaF7ABCbB3aB280e80D007FD31fcE26510e9` | v5.8.5                    |
| VaultPortal         | `0x027e3704fC5C16522e9393d04C60A3ac5c0d775f` |                           |
| Standard Token Impl | `0x87D5f292ba33011997641C7a7Bd2b17799aaA814` | Vanity suffix: 8888       |
| Tax Token V3 Impl   | `0xE6Ff967a887084c16D0fD71548CF709542cc1557` |                           |
| Tax Token Helper    | `0xD64441e5FcD02D342B8cf6eBA10Ef6E40d0dA90f` |                           |
| SwapRegistry        | `0xEd62Df92e52b89C8100F8EC3B8Eefea073df3408` | Dividend-token swap paths |

### Robinhood Chain Testnet

| Name                | Address                                      | Notes               |
| ------------------- | -------------------------------------------- | ------------------- |
| Portal              | `0x26605f322f7fF986f381bB9A6e3f5DAb0bEaEb09` | v5.14.16            |
| VaultPortal         | `0xe9F7AB7DE8FB8756acbB6a1cd13316a43308197B` |                     |
| Standard Token Impl | `0x88882688a067FE97E11C2185b996286e53132222` | Vanity suffix: 8888 |
| Tax Token V3 Impl   | `0x7777C8743C88B3aff3cf262135beF2c8b2e83333` | Vanity suffix: 7777 |
| Tax Token Helper    | `0xb10bD2672aE63735d677164A54B573a016f0203C` |                     |

Tax Token V1/V2 implementations are only used by legacy tokens; they are listed in the archived address page (`/en/flap/developers/deployed-contract-addresses`).

## Infrastructure

Shared services that vaults and apps on either protocol can use.

### BNB Chain

| Name                           | Address                                      | Notes                                                                                 |
| ------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------- |
| Trigger Service                | `0xcf4EE25035CF883895110f367F5BA8172416a7F9` | Flap Trigger Service                                                                  |
| AI Provider (`FlapAIProvider`) | `0xaEe3a7Ca6fe6b53f6c32a3e8407eC5A9dF8B7E39` | AI Oracle and Video Generator                                                         |
| FlapVaultEx                    | `0x000048Df69f3d2af22Df6DC2d3B01FB592b90000` | Swap executor for vaults                                                              |
| X General Verifier             | `0xcA8DBE6CAC4BFDc41226b0BaF2359fd99989b3E4` | Flap X Verifier                                                                       |
| Candy Box                      | `0x6255fbd731272a517022e99f6CaCf6A5De9414Ee` | Flap Candy Box                                                                        |
| FlapTokenLocker                | `0x0000A8B6741441BB4Ba0DFE313a2bc7b2Cf10000` | Flap Token Locker                                                                     |
| FlapTokenRegistry              | `0x0000e9f9F5e469f0EEC27F192B4DdDE04D4c0000` | Upgradeable proxy; admission for the locker                                           |
| FlapGasRegistry                | `0x0Cd41FcA6f5F86795b26F91Aa5aDE43BcEA05924` | Upgradeable proxy; allowlist and fee receiver (Gas Sponsorship)                       |
| TCG VaultRegistry              | `0xB7f4398BEECE5Ec0da06497e647107D697c55c66` | Vault authorization for `RPack` pools                                                 |
| TCG TicketSwapRouter           | `0x0C0Ba851B26DD63D013d4032Ee1A02197f82446a` | Cross-pool `RPack` swapper (1:1 USDT face value)                                      |
| TCG ValidatorV2                | `0x8f10ab16bE3B40e48c867C1471e4888FA8318e15` | Pull & sale validator for `RPack` pools                                               |
| TCG Ticket Pool (128 USDT)     | `0x6AA17dA94E00B2F950a9a7cCadF72396413701ee` | `bw-x-renaiss-128`; ticket `RPack-128` (`0x10Abb582B0CC28D406541638D10C8c162dD8Cb8C`) |
| TCG Ticket Pool (28 USDT)      | `0xE0AC388af80C142D5bF2b9864E404E9aDBb3CFe7` | `pandora-28`; ticket `RPack-28` (`0xCa7E9F4D4354dFC473128cf426bFA5c53AbFA12c`)        |
| Flap Guardian                  | `0x9e27098dcD8844bcc6287a557E0b4D09C86B8a4b` | Upgrade authority of low-risk (verified) vaults                                       |

### BNB Chain Testnet

| Name                           | Address                                      | Notes                         |
| ------------------------------ | -------------------------------------------- | ----------------------------- |
| Trigger Service                | `0x560E9830926C9e0EB98a59c6b9902383Fc0D9Eb2` |                               |
| AI Provider (`FlapAIProvider`) | `0xFfddcE44e8cFf7703Fd85118524bfC8B2f70b744` | AI Oracle and Video Generator |
| FlapVaultEx                    | `0xa35AE5b62bA52d91F4952EbD3eC015B87BceEF00` | Settles at fixed mock prices  |
| X General Verifier             | `0x236C4AF8e0674fB22a139DDE4C2A518CBA819932` |                               |
| Candy Box                      | `0x8e6C16Bf07022a7Da9398B543f38846E9355Bd70` |                               |
| FlapTokenLocker                | `0x0000A8B6741441BB4Ba0DFE313a2bc7b2Cf10000` |                               |
| FlapTokenRegistry              | `0x0000e9f9F5e469f0EEC27F192B4DdDE04D4c0000` |                               |

### Robinhood Chain

| Name               | Address                                      |
| ------------------ | -------------------------------------------- |
| Trigger Service    | `0xD3421B1b616a72bB88993A0cf75709BB8D532cc1` |
| X General Verifier | `0xccDaB0d5Bc6E0aCb8B157cffFA062688Aa849c17` |

### Robinhood Chain Testnet

| Name            | Address                                      |
| --------------- | -------------------------------------------- |
| Trigger Service | `0x34e7624e2c8F944Db1adD9a604fdB7C439CaEa1c` |

## Constants

| Name                                                    | Value                                             | Source                                                      |
| ------------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------- |
| `MAGIC_DIVIDEND_SELF`                                   | `0xfEEDFEEDfeEDFEedFEEdFEEDFeEdfEEdFeEdFEEd`      | `IPortal.sol`: dividend in the launched token itself        |
| `MAGIC_DIVIDEND_COMPUTED`                               | `0xC0Dec0dec0DeC0Dec0dEc0DEC0DEC0DEC0DEC0dE`      | `IPortal.sol`: dividend token computed by the vault factory |
| `CREATOR_EXTENSION_ID`                                  | `keccak256("flap.extension.creator.v1")`          | `LaunchExtensionHelper.sol`                                 |
| `EXTENSION_ARRAY_ID`                                    | `keccak256("flap.extensions.v1")`                 | `LaunchExtensionHelper.sol`                                 |
| `FlapDirectLaunched` schema id for `DirectLaunchV2Data` | `keccak256("DirectLaunchV2(DirectLaunchV2Data)")` | Build an Indexer                                            |
| `SALT_LOCK_FEE()`                                       | 0.01 BNB on BNB Chain, not refundable             | Build on Pool Launch                                        |
