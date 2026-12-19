import type * as PrivacyPoolsSdk from "@0xbow/privacy-pools-v2-sdk";
import type {
  CircuitManifest,
  PoolSession,
  RelayerChainDetails,
  RelayerInfo,
} from "@0xbow/privacy-pools-v2-sdk";
import { type Address, keccak256, toBytes, toHex, zeroAddress } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { z } from "zod";

import type { ChainConfig, NetworkConfig, PrivacyPoolsConfig } from "@/config/networks";
import { routedFetch } from "@/features/network";
import { getWalletClient } from "@/features/wallet";

import type { ExecutionMode } from "./route-adapter";

export type PrivacyPoolsModule = typeof PrivacyPoolsSdk;

export type PoolContext = {
  sdk: PrivacyPoolsModule;
  session: PoolSession;
  relayer: RelayerInfo;
};

const RELAYER_NAME = "0xbow";
const REVOCABLE_KEY_INDEX = "0x0";
const DERIVATION_PURPOSE =
  "This signature is used to deterministically derive application-specific secrets from your master seed. It is not a transaction and will not cost any gas.";

const relayerFeeSchema = z.object({ feeAmount: z.coerce.bigint() });

const contexts = new Map<string, Promise<PoolContext>>();

function loadPrivacyPoolsSdk() {
  return import("@0xbow/privacy-pools-v2-sdk");
}

async function readJson(response: Response) {
  if (!response.ok) {
    throw new Error(`Relayer returned ${response.status}`);
  }
  return response.json() as Promise<unknown>;
}

export async function fetchRelayerFee(
  config: PrivacyPoolsConfig,
  chainId: number,
  asset: Address,
  amount: bigint,
  signal?: AbortSignal,
) {
  const response = await routedFetch(`${config.relayerUrl}/v1/quote/evm/${chainId}/receive`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ asset, commit: false, amount: amount.toString(), extraGas: false }),
    signal,
  });
  return relayerFeeSchema.parse(await readJson(response)).feeAmount;
}

async function fetchRelayerDetails(
  sdk: PrivacyPoolsModule,
  config: PrivacyPoolsConfig,
  chainId: number,
): Promise<RelayerChainDetails> {
  const response = await routedFetch(`${config.relayerUrl}/v1/details/evm/${chainId}`);
  return sdk.RelayerChainDetailsSchema.parse(await readJson(response));
}

function secretDerivation(sdk: PrivacyPoolsModule, account: Address) {
  const addressHash = keccak256(toBytes(account));
  const typedData = {
    domain: {
      name: "Standardized Secret Derivation",
      version: "1",
      verifyingContract: zeroAddress,
      salt: keccak256(toHex(sdk.APP_IDENTIFIER)),
    },
    types: {
      SecretDerivation: [
        { name: "purpose", type: "string" },
        { name: "addressHash", type: "bytes32" },
      ],
    },
    primaryType: "SecretDerivation",
    message: { purpose: DERIVATION_PURPOSE, addressHash },
  } as const;
  return { addressHash, typedData };
}

async function deriveProtocolKeys(
  sdk: PrivacyPoolsModule,
  walletClient: ReturnType<typeof getWalletClient> | undefined,
  account: Address,
) {
  const { addressHash, typedData } = secretDerivation(sdk, account);
  const signature = walletClient
    ? await walletClient.signTypedData(typedData)
    : await privateKeyToAccount(generatePrivateKey()).signTypedData(typedData);
  const keys = new sdk.CryptoService().deriveKeysFromSignature({
    signature,
    signerAddress: account,
    addressHash,
    revocableKeyIndex: REVOCABLE_KEY_INDEX,
  });
  return { ...keys, revocableKeyIndex: REVOCABLE_KEY_INDEX } as const;
}

function withHexDigests(manifest: CircuitManifest): CircuitManifest {
  return Object.fromEntries(
    Object.entries(manifest).map(([name, entry]) => [
      name,
      Object.fromEntries(
        Object.entries(entry).map(([key, value]) => [
          key,
          key.endsWith("Sha256") && typeof value === "string" && !value.startsWith("0x")
            ? `0x${value}`
            : value,
        ]),
      ),
    ]),
  ) as CircuitManifest;
}

async function createPoolContext(
  config: PrivacyPoolsConfig,
  chain: ChainConfig,
  account: Address,
  mode: ExecutionMode,
): Promise<PoolContext> {
  const sdk = await loadPrivacyPoolsSdk();
  const walletClient = mode === "live" ? getWalletClient(chain.chain) : undefined;
  const protocolKeys = await deriveProtocolKeys(sdk, walletClient, account);
  const details = await fetchRelayerDetails(sdk, config, chain.chain.id);
  const relayer = sdk.relayerInfoFromDetails(
    { url: config.relayerUrl, name: RELAYER_NAME },
    details,
  );
  const origin = window.location.origin;
  const builder = sdk.PoolSessionBuilder.fromConfig({
    chainId: chain.chain.id,
    rpcUrl: `${origin}/api/rpc/${chain.chain.id}`,
    ownerAddress: account,
    deployment: config.deployment,
    deploymentBlock:
      config.deploymentBlock === undefined ? undefined : toHex(config.deploymentBlock),
    protocolKeys,
    aspUrl: config.aspUrl,
    relayers: [relayer],
    circuitGatewayUrls: [`${origin}/api/ipfs`],
    circuitManifest: withHexDigests(sdk.DEFAULT_CIRCUIT_MANIFEST),
    ...(walletClient && {
      persistentStorage: { type: "local" },
      walletInteractor: { type: "EIP1193", provider: walletClient.transport },
    }),
  }).withRelayerDetails(details);
  if (config.swaps) {
    builder.withSwapQuoteProvider(
      new sdk.LiFiSwapQuoteProvider({ apiUrl: `${origin}/api/lifi` }, { fetch: routedFetch }),
    );
  }
  return { sdk, session: await builder.create(), relayer };
}

export function getPoolContext(
  network: NetworkConfig,
  chain: ChainConfig,
  account: Address,
  mode: ExecutionMode,
) {
  const config = network.privacyPools;
  if (!config) {
    throw new Error("Privacy Pools is not configured on this network");
  }
  const key = `${mode}:${network.name}:${account.toLowerCase()}`;
  const cached = contexts.get(key);
  if (cached) {
    return cached;
  }
  const context = createPoolContext(config, chain, account, mode).catch((error: unknown) => {
    contexts.delete(key);
    throw error;
  });
  contexts.set(key, context);
  return context;
}
