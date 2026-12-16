# Concepts

Source: https://docs.privacypools.com/introduction/what-is-pp-v2, https://docs.privacypools.com/introduction/v1-vs-v2, https://docs.privacypools.com/introduction/threat-model, https://docs.privacypools.com/concepts/notes, https://docs.privacypools.com/concepts/commitments-and-nullifiers, https://docs.privacypools.com/concepts/keys, https://docs.privacypools.com/concepts/keystore-tree, https://docs.privacypools.com/concepts/state-tree, https://docs.privacypools.com/concepts/asp-attestation, https://docs.privacypools.com/concepts/discoverable-vs-oob, https://docs.privacypools.com/concepts/selective-disclosure, https://docs.privacypools.com/concepts/stealth-addresses, https://docs.privacypools.com/concepts/yield-shares, https://docs.privacypools.com/using/*, monorepo `packages/core-sdk/src/types/NoteStatus.ts`, `packages/core-sdk/src/constant/NoteManager.ts`

## What v2 is

A shielded-pool protocol (0xbow, built with Wonderland) with private in-pool transfers, private withdrawals, selective disclosure, and ASP-mediated compliance. One multi-asset pool per chain gives a unified anonymity set. Features: private transfers, receive at any EVM address, keystore account (no separate seed phrase), multi-asset pool, receipts and viewing keys, private Aave yield (ppUSDC-style shares), intents (withdraw-and-swap, reshield, swap-and-deposit through LiFi with the route frozen in the proof), batch withdrawal (up to ten proofs), stealth withdrawal (ERC-5564), relayed registration (EIP-712 or ERC-1271, so a Safe can hold an account). Announced as coming: multisig spending, conditional spending, hardware wallet support.

## v1 vs v2

| v1                                                        | v2                                                                                                 |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Deposits create commitments partially or fully withdrawn  | Notes are the unit of value; deposit, transfer, withdraw operate on notes                          |
| Privacy needs a withdrawal to a fresh address             | Private in-pool transfers and private withdrawals                                                  |
| Mnemonic-derived account generates nullifiers and secrets | Keystore registration separates nullifying, authorization, viewing keys                            |
| Separate Privacy Pools seed phrase                        | Keys derived from one wallet signature                                                             |
| Viewing keys reveal account activity                      | Per-transaction receipts plus viewing keys                                                         |
| One pool and anonymity set per asset                      | One multi-asset pool per chain                                                                     |
| ASP approval gates private withdrawals                    | ASP approval gates every private spend and extends to all notes descended from an approved deposit |

Unchanged: Groth16 ZK proofs, 0xbow ASP screening, non-custodial, ragequit always available.

## Notes

A note is a record of shielded value for one account. A balance is a set of notes, each spent independently.

| Field             | Meaning                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| `commitment`      | `Poseidon(precommitment, label)`, the on-chain identifier                                              |
| `value`           | amount in the asset's smallest unit (hex string in the SDK)                                            |
| `tokenId`         | asset address; native coin uses `0xeeee…eeee`                                                          |
| `label`           | deposit lineage tag `Poseidon(precommitment, depositSecret)`, carried through transfers                |
| `ownerAddress`    | EVM address that controls the note, or `0x0…0` for non-owned recipient notes pending out-of-band claim |
| `noteSecret`      | 32-byte secret; feeds `noteAddressHash`                                                                |
| `noteAddressHash` | `Poseidon(ownerAddress, noteSecret)`                                                                   |
| `isOwned`         | `true` for normal notes, `false` for draft recipient notes the session generated as sender             |
| `status`          | see lifecycle below                                                                                    |
| `createdAtBlock`  | the on-chain `block.timestamp` at insertion (hex), not a block number                                  |
| `spentAtBlock`    | block number when the nullifier was published, `null` while unspent                                    |
| `txHash`          | note-creation transaction                                                                              |
| `depositSecret`   | only on the note that originated its lineage                                                           |

### Status lifecycle

Docs list `INACTIVE`, `PENDING`, `ACTIVE`, `SPENT`, `REJECTED`, `EXITED`. The monorepo at commit `61fac03` (SDK 1.0.2) adds `EXIT_PENDING` (a ragequit that is mined but not settled; gated by `SDK_FEATURES.provisionalExitStatus`).

- `INACTIVE`: draft or unclaimed note the session knows but cannot spend.
- `PENDING`: deposit awaiting ASP attestation, or transact output awaiting chain inclusion.
- `ACTIVE`: spendable (the only spendable state).
- `SPENT`: nullifier published.
- `EXIT_PENDING`: ragequit mined, not settled (SDK 1.0.2).
- `EXITED`: ragequit completed.
- `REJECTED`: ASP refused; recoverable via ragequit.

`VALID_STATUS_TRANSITIONS` at SDK 1.0.2 (`InvalidStatusTransitionError` otherwise):

| From           | Allowed to                                                |
| -------------- | --------------------------------------------------------- |
| `INACTIVE`     | `INACTIVE`, `PENDING`, `EXIT_PENDING`, `EXITED`           |
| `PENDING`      | `PENDING`, `ACTIVE`, `EXIT_PENDING`, `EXITED`, `REJECTED` |
| `ACTIVE`       | `ACTIVE`, `SPENT`, `EXIT_PENDING`, `EXITED`, `REJECTED`   |
| `SPENT`        | `SPENT`                                                   |
| `EXIT_PENDING` | `EXIT_PENDING`, `EXITED`, `ACTIVE`, `SPENT`               |
| `EXITED`       | `EXITED`                                                  |
| `REJECTED`     | `REJECTED`, `ACTIVE`, `SPENT`, `EXIT_PENDING`, `EXITED`   |

The docs' table (pinned earlier) has `REJECTED` to `REJECTED`, `EXITED` only. On `SPENT` / `EXITED`, `spentAtBlock ??= currentBlock ?? bigintToHex(syncCursor)`.

Why notes: per-spend privacy (fresh nullifier per spend), composability (`transact_NxM` splits and merges), per-note selective disclosure.

## Commitments and nullifiers

```text
noteAddressHash = Poseidon(ownerAddress, noteSecret)
precommitment   = Poseidon(noteAddressHash, tokenId, value, metadata)
commitment      = Poseidon(precommitment, label)
label           = Poseidon(precommitment, depositSecret)
nullifier       = Poseidon(privateNullifyingKey, commitment)
```

`metadata` is 0 in v2.0. The chain stores spent nullifiers in `PoolVault.spentNullifiers`; a second spend of the same note collides and reverts (`PoolVault_NullifierAlreadySpent`). The chain cannot link a nullifier to its commitment without `privateNullifyingKey`. All notes of a wallet share one nullifying key, but nullifiers of different notes look unrelated.

```ts
const timestamp = await poolVault.read.commitments([BigInt(commitment)]);
if (timestamp === 0n) throw new Error("commitment not in state tree");
const spent = await poolVault.read.spentNullifiers([BigInt(nullifier)]);
if (spent !== 0n) throw new Error("note already spent");
```

## Keys

One EIP-712 signature yields three private keys plus one public key:

| Key                    | Role                                                                                                                                                            | If leaked                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `privateNullifyingKey` | derives nullifiers; required by every spend proof                                                                                                               | attacker can link your nullifiers to known commitments; cannot spend without note secret and revocable-key authorization |
| `privateRevocableKey`  | authorization (`authDigest = Poseidon(AUTH_TYPE_DIRECT_KEY, privateRevocableKey)`, `AUTH_TYPE_DIRECT_KEY` = 0); rotatable, `revocableKeyIndex` counts rotations | rotate it                                                                                                                |
| `viewingPrivateKey`    | decrypts incoming note payloads (X25519)                                                                                                                        | full incoming history exposed, no spend                                                                                  |
| `viewingPublicKey`     | `x25519.getPublicKey(viewingPrivateKey)`, published in `Keystore.viewingKeys(address)`                                                                          | public by design                                                                                                         |

Derivation (SDK `CryptoService.deriveKeysFromSignature`): `payload = buildSecretDerivationPayload(owner)`, `signature = signTypedData(payload)`, `rootSecret = HKDF(sha256, ikm=r, salt=signerAddress, info=ROOT_DERIVATION_INFO, L=32)`, `appSecret = HKDF(sha256, ikm=rootSecret, salt=APP_IDENTIFIER, info=APP_DERIVATION_INFO, L=32)`, keys `= deriveKeys(appSecret, revocableKeyIndex)`. Constants in SDK 1.0.2: `ROOT_DERIVATION_INFO` `"Standardized-Secret-Derivation-v1-Root"`, `APP_DERIVATION_INFO` `"Standardized-Secret-Derivation-v1-App"`, `APP_IDENTIFIER` `"TODO-privacy-pools-v2"`. Requires a standard 65-byte ECDSA signature.

The EIP-712 payload builder is not in the SDK (by design). Reference: `apps/sample/src/keystore/secretDerivationPayload.ts`:

```ts
import { APP_IDENTIFIER } from "@0xbow/privacy-pools-v2-sdk";
import { keccak256, toBytes, toHex, type Address } from "viem";

export function buildSecretDerivationPayload(signerAddress: Address) {
  return {
    domain: {
      name: "Standardized Secret Derivation",
      version: "1",
      verifyingContract: "0x0000000000000000000000000000000000000000",
      salt: keccak256(toHex(APP_IDENTIFIER)),
    },
    message: {
      purpose:
        "This signature is used to deterministically derive application-specific secrets from your master seed. It is not a transaction and will not cost any gas.",
      addressHash: keccak256(toBytes(signerAddress)),
    },
    primaryType: "SecretDerivation",
    types: {
      EIP712Domain: [
        { name: "name", type: "string" },
        { name: "version", type: "string" },
        { name: "verifyingContract", type: "address" },
        { name: "salt", type: "bytes32" },
      ],
      SecretDerivation: [
        { name: "purpose", type: "string" },
        { name: "addressHash", type: "bytes32" },
      ],
    },
  } as const;
}
```

The purpose string must stay byte-for-byte stable: any deviation derives a different account. Keys are held in memory; the SDK never persists them. Re-signing re-derives the same keys (wallet recovery). After a rotation, re-derive at the current `revocableKeyIndex` (recover it with `session.discoverRevocableKeyIndex(...)`).

## Keystore tree

Merkle tree (depth 18, up to 262,144 accounts). Leaf `Poseidon(ownerAddress, nullifyingKeyHash, authDigest)` with `nullifyingKeyHash = Poseidon(privateNullifyingKey)`. The viewing key is not in the leaf; it lives in `Keystore.viewingKeys(address)`. Registration = two transactions (`setAuthPolicy`, `setViewingKey`). Registration does not gate receiving (out-of-band still works) but every transfer, withdrawal and ragequit proves keystore membership. Deposits never check the keystore. A superseded keystore root stays valid for `keystoreRootLiveness` (1200 s on deployed config), which is also a revocation delay after rotation.

## State tree

LeanIMT, depth 22 (4,194,304 leaves) shared by commitment leaves and nullifier leaves. Inserted leaf is `Poseidon(COMMITMENT_LEAF_TAG, commitment, block.timestamp)`. The vault keeps the last `rootHistorySize` roots (16). `createdAtBlock` holds that timestamp; a wrong value fails spends with "Leaf X not found in tree". Ragequit checks commitment existence through the `commitments` mapping instead of a Merkle proof. Fresh transactions may briefly read 0 from `commitments(...)`; poll with retries (`resolveCommitmentTimestamp`).

## ASP attestation

The Association Set Provider (operated by 0xbow) screens deposit labels:

1. Deposit creates a `PENDING` note; Entrypoint calls `ASPRegistry.registerLabel(aspCiphertext)`, emitting `LabelRegistered`.
2. The ASP decrypts the opening (value, tokenId, noteAddressHash, depositSecret) with its X25519 key and applies policy.
3. Approved labels go into a new Merkle root; a `POSTMAN_ROLE` account calls `ASPRegistry.updateASPRoot(root, ipfsCID)`.
4. The next `discoverNotes()` moves the note to `ACTIVE`.

Descendant notes inherit approval. Rejected labels move notes to `REJECTED`; ragequit recovers them. Approval is "often within an hour, up to 7 days". Spends require the proof's ASP root to equal `latestASPRoot()` exactly. Details in [asp.md](asp.md).

## Delivery modes

| Mode              | When                                                                          | On-chain                                                                                                                                 |
| ----------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Discoverable      | recipient registered a viewing key                                            | `Note` event with payload encrypted via fresh ephemeral X25519 ECDH; `hint` is a random 32 bytes; recipient finds it by trial decryption |
| Out-of-band (OoB) | recipient not registered, sender opted in with `allowOutOfBandFallback: true` | no recipient `Note` event; sender hands `noteSecret` over a secure channel; recipient imports it                                         |
| Payment request   | recipient issued a request                                                    | payload encrypted to a per-request HKDF-derived key; `hint` = `tag` = `Poseidon([paymentId])`                                            |

The SDK auto-selects discoverable when the keystore has a key; otherwise it throws `RecipientViewingKeyUnregistered` unless `allowOutOfBandFallback: true`.

## Selective disclosure

Ladder from narrow to broad: payment receipt (one outgoing payment, contains `noteSecret`), single-note shared secret (one incoming discoverable note, `ecdh(viewingPrivateKey, ephemeralPubKey)`), viewing private key (all incoming history, past and future, irreversible). Receipt verification: recompute `noteAddressHash`, recompute `commitment`, check `PoolVault.commitments(commitment) != 0` at a known pool address. A receipt proves existence, not unspent-ness.

## Stealth addresses

Withdrawals can pay a one-time ERC-5564 address, announced atomically through `PrivacyPoolRelay.relayAndAnnounce`, which requires `announcement.stealthAddress == PayoutRouting.recipient`.

|                  | `SCHEME_CANONICAL`       | `SCHEME_FLUIDKEY`         |
| ---------------- | ------------------------ | ------------------------- |
| `schemeId`       | `0x0001`                 | `0xfffe` (placeholder)    |
| ECDH against     | recipient viewing pubkey | recipient spending pubkey |
| Point op         | `S = B + hash·G`         | `S = B·hash`              |
| Ephemeral pubkey | 33-byte compressed       | 65-byte uncompressed      |
| Scanner needs    | viewing key              | spending key              |

Only the canonical announcer `0x55649E01B5Df198D18D95b5cc5051630cfD45564` is accepted. A canonical scanner silently finds nothing on FluidKey bytes. Stealth does not compose with batch withdrawal or yield unwraps.

## Yield shares

A yield note holds a fixed count of PPYieldToken shares (ERC-4626, non-rebasing, always 18 decimals) over an Aave v3 aToken. Fixed share count avoids leaking holding time; yield is realised only on unwrap. Value = `totalAssets() / totalSupply()`; fee `feeBps` (max 2000 = 20%) on yield only. Share-denominated `minAmount` / `maxRelayFee` are 10^12 times plain-USDC figures for 6-decimal assets. Size deposits in standard share amounts (`PPRouter.depositExactShares`) to avoid partitioning the anonymity set by deposit rate. Show users `previewRedeem(shares)`, never the raw share count. A ragequit of a yield note pays shares (use `PPYieldTokenZap.redeemToUnderlying` or `PPYieldToken.redeem`).

## Threat model summary

| Adversary                | Sees / can                                                                            | Cannot                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Chain observer           | deposits (address, amount), transact in/out counts, withdrawals (destination, amount) | which commitment was spent, transfer recipient, deposit-to-spend link                |
| Malicious ASP            | refuse or selectively attest; sees deposit labels and openings                        | freeze funds (ragequit), decrypt transfer payloads, derive nullifiers                |
| Compromised relayer      | asset, fee, public outflow, proof shape, encrypted payloads, IP; can refuse or censor | steal or redirect (proof binds destination), see sender/recipient/transfer amount    |
| Viewing key leak         | all incoming notes                                                                    | spend                                                                                |
| Wallet key leak          | re-derive all keys, full access                                                       | (move funds to a fresh wallet fast)                                                  |
| Trusted setup compromise | forge any proof                                                                       | (keys come from a multi-party ceremony; verify the 27 verifiers match ceremony keys) |

Root freshness: state root accepted from the last 16; keystore root accepted up to 1200 s after supersession; ASP root must equal `latestASPRoot()` exactly, so every new ASP root publication invalidates in-flight transact proofs (rebuild). Ragequit bypasses the ASP root. `UPGRADER_ROLE` can swap any verifier on PoolVault.

Privacy hygiene from the app docs: withdrawing your full balance in one go can match deposit and withdrawal amounts (the app offers "Withdraw 75% instead"); round amounts help; a single withdrawal draws on at most five deposits.
