import type * as AnomaSdk from "@anomaorg/anoma-app-sdk";
import type {
  AppResource,
  Parameters,
  SupportedChainConfig,
  TokenRegistry,
  UserKeyring,
} from "@anomaorg/anoma-app-sdk";
import {
  type Address,
  bytesToHex,
  getAddress,
  type Hex,
  hexToBytes,
  isAddress,
  isHex,
  parseUnits,
} from "viem";
import { z } from "zod";

import { PUBLIC_ENV } from "@/config/env";
import type { ChainConfig } from "@/config/networks";
import { routedFetch } from "@/features/network";
import { getWalletClient } from "@/features/wallet";

import { RouteUnavailableError } from "./route-adapter";

const KEYRING_MESSAGE = "Claire AnomaPay keyring v1";
const KEYRING_SALT = "claire:anomapay-keyring";
const KEYRING_STORAGE_PREFIX = "claire:anomapay-keyring:";

const hexSchema = z.custom<Hex>((value) => typeof value === "string" && isHex(value));
const addressSchema = z
  .string()
  .refine((value) => isAddress(value, { strict: false }))
  .transform((value) => getAddress(value));

const configSchema = z.object({
  configurations: z.array(
    z.object({
      chain: z.string(),
      chainId: z.number(),
      enabled: z.boolean(),
      testnet: z.boolean(),
      protocolAdapterAddress: addressSchema,
      transferLogicVerifyingKey: z.string(),
      forwarderAddress: addressSchema,
      percentageFee: z.number(),
      baseFee: z.number(),
      resourceFee: z.number(),
      feeDiscoveryPk: z.string(),
      feeEncryptionPk: z.string(),
      feeAuthorityPk: z.string(),
      feeNullifierKeyCommitment: z.string(),
      genericCallForwarderAddress: addressSchema,
      genericCallLogicVerifyingKey: z.string(),
      tokens: z.array(
        z.object({
          address: addressSchema,
          decimals: z.number(),
          name: z.string(),
          symbol: z.string(),
          feeEnabled: z.boolean(),
        }),
      ),
    }),
  ),
});

const keyPairJsonSchema = z.record(z.string(), hexSchema);
const keyringJsonSchema = z.object({
  authorityKeyPair: keyPairJsonSchema,
  discoveryKeyPair: keyPairJsonSchema,
  encryptionKeyPair: keyPairJsonSchema,
  nullifierKeyPair: keyPairJsonSchema,
  storageKey: hexSchema,
});

const tagsSchema = z.object({
  resources: z.array(
    z.object({
      chain: z.number(),
      resources: z.array(
        z.object({
          resource_payload: z.object({ blob: z.string() }),
          transaction_hash: z.string(),
          timestamp: z.number().optional(),
        }),
      ),
    }),
  ),
});

const nullifyingSchema = z.array(z.object({ nullifiers: z.array(z.object({ tag: z.string() })) }));
const submitSchema = z.object({ requestId: z.string() });
const resultSchema = z.object({
  status: z.string(),
  transactionHash: hexSchema.nullish(),
  error: z.string().nullish(),
});
const feeSchema = z.object({
  baseFee: z.string(),
  percentageFee: z.string(),
  token: z.object({ decimals: z.number() }),
});
const swapQuoteSchema = z.object({
  expiry: z.number(),
  minBuyAmount: z.coerce.bigint(),
  approvalTarget: addressSchema,
  tx: z.object({ to: addressSchema, data: hexSchema, value: z.coerce.bigint() }),
});
const swapErrorSchema = z.object({ error: z.object({ message: z.string().optional() }) });

export type SwapQuote = z.infer<typeof swapQuoteSchema>;

let sdkPromise: Promise<typeof AnomaSdk> | undefined;
let configPromise: Promise<z.infer<typeof configSchema>> | undefined;

function baseUrl(url: string | undefined, missing: string) {
  if (!url) {
    throw new RouteUnavailableError(missing);
  }
  return url.replace(/\/+$/, "");
}

function backendUrl() {
  return baseUrl(PUBLIC_ENV.NEXT_PUBLIC_ANOMA_BACKEND_URL, "Backend access pending");
}

function indexerUrl() {
  return baseUrl(PUBLIC_ENV.NEXT_PUBLIC_ANOMA_INDEXER_URL, "Indexer access pending");
}

function toBytes(hex: string) {
  return new Uint8Array(hexToBytes(`0x${hex.replace(/^0x/, "")}`));
}

function stripHex(hex: string) {
  return hex.replace(/^0x/, "").toLowerCase();
}

function jsonBody(body: unknown) {
  return JSON.stringify(body, (_key, value: unknown) =>
    typeof value === "bigint" ? value.toString() : value,
  );
}

async function parseResponse<T>(response: Response, schema: z.ZodType<T>) {
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(`AnomaPay ${response.status}${detail ? `: ${detail}` : ""}`);
  }
  return schema.parse(await response.json());
}

async function getJson<T>(url: string, schema: z.ZodType<T>, signal?: AbortSignal) {
  return parseResponse(await routedFetch(url, { signal }), schema);
}

async function postJson<T>(url: string, body: unknown, schema: z.ZodType<T>) {
  const response = await routedFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: jsonBody(body),
  });
  return parseResponse(response, schema);
}

function snakeKeys(resource: object) {
  return Object.fromEntries(
    Object.entries(resource).map(([key, value]) => [
      key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
      value,
    ]),
  );
}

function toWire(parameters: Parameters) {
  return {
    resources: parameters.resources.map((entry) =>
      "consumed" in entry
        ? { consumed: { ...entry.consumed, resource: snakeKeys(entry.consumed.resource) } }
        : { created: { ...entry.created, resource: snakeKeys(entry.created.resource) } },
    ),
  };
}

export function loadAnomaSdk() {
  sdkPromise ??= import("@anomaorg/anoma-app-sdk")
    .then(async (sdk) => {
      await sdk.initSdk();
      return sdk;
    })
    .catch((error: unknown) => {
      sdkPromise = undefined;
      throw error;
    });
  return sdkPromise;
}

export async function getAnomaChain(chain: ChainConfig): Promise<SupportedChainConfig> {
  configPromise ??= getJson(`${backendUrl()}/api/v1/configuration/all`, configSchema).catch(
    (error: unknown) => {
      configPromise = undefined;
      throw error;
    },
  );
  const config = (await configPromise).configurations.find(
    (entry) => entry.enabled && entry.chainId === chain.chain.id,
  );
  if (!config) {
    throw new RouteUnavailableError(`AnomaPay does not list ${chain.chain.name}`);
  }
  return {
    chainId: config.chainId,
    enabled: config.enabled,
    testnet: config.testnet,
    protocolAdapterAddress: config.protocolAdapterAddress,
    transferLogicVerifyingKey: config.transferLogicVerifyingKey,
    forwarderAddress: config.forwarderAddress,
    percentageFee: config.percentageFee,
    baseFee: config.baseFee,
    resourceFee: config.resourceFee,
    genericCallForwarderAddress: config.genericCallForwarderAddress,
    genericCallLogicVerifyingKey: config.genericCallLogicVerifyingKey,
    network: config.chain,
    tokens: config.tokens.map((token) => ({ ...token, network: config.chain })),
    feePublicKeys: {
      authorityPublicKey: toBytes(config.feeAuthorityPk),
      discoveryPublicKey: toBytes(config.feeDiscoveryPk),
      encryptionPublicKey: toBytes(config.feeEncryptionPk),
      nullifierKeyCommitment: toBytes(config.feeNullifierKeyCommitment),
    },
  };
}

function storageKey(account: Address) {
  return `${KEYRING_STORAGE_PREFIX}${account.toLowerCase()}`;
}

export function readKeyring(sdk: typeof AnomaSdk, account: Address): UserKeyring | undefined {
  try {
    const stored = window.sessionStorage.getItem(storageKey(account));
    const parsed = stored ? keyringJsonSchema.safeParse(JSON.parse(stored)) : undefined;
    return parsed?.success ? sdk.fromUserKeyringJson(parsed.data) : undefined;
  } catch {
    return undefined;
  }
}

export async function deriveKeyring(
  sdk: typeof AnomaSdk,
  account: Address,
  chain: ChainConfig,
): Promise<UserKeyring> {
  const signature = await getWalletClient(chain.chain).signMessage({ message: KEYRING_MESSAGE });
  const keyring = sdk.createUserKeyringFromIkm(toBytes(signature), KEYRING_SALT);
  try {
    window.sessionStorage.setItem(
      storageKey(account),
      JSON.stringify(sdk.toUserKeyringJson(keyring)),
    );
  } catch {
    return keyring;
  }
  return keyring;
}

async function fetchTags(indexer: string, keyring: UserKeyring) {
  const secret = bytesToHex(keyring.discoveryKeyPair.privateKey);
  const response = await routedFetch(`${indexer}/tags/${secret}`);
  if (response.status !== 404) {
    return parseResponse(response, tagsSchema);
  }
  await postJson(
    `${indexer}/add_key`,
    { public_key: bytesToHex(keyring.discoveryKeyPair.publicKey), secret_key: secret },
    z.unknown(),
  );
  return getJson(`${indexer}/tags/${secret}`, tagsSchema);
}

export async function loadResources(
  sdk: typeof AnomaSdk,
  keyring: UserKeyring,
  chain: SupportedChainConfig,
): Promise<AppResource[]> {
  const indexer = indexerUrl();
  const tags = await fetchTags(indexer, keyring);
  const encrypted = tags.resources
    .filter((group) => group.chain === chain.chainId)
    .flatMap((group) =>
      group.resources.map((item) => ({
        payload: `0x${stripHex(item.resource_payload.blob)}` as const,
        transactionHash: item.transaction_hash,
        transactionTimestamp: item.timestamp ?? 0,
        chainId: group.chain,
      })),
    );
  const decrypted = await sdk.deserializeResourcesPayload(
    keyring.encryptionKeyPair.privateKey,
    encrypted,
  );
  const owned = sdk.attachNullifiers(
    sdk.pickNonEphemeralResources(decrypted),
    new sdk.NullifierKey(keyring.nullifierKeyPair.nk),
  );
  if (owned.length === 0) {
    return [];
  }
  const spent = await postJson(
    `${indexer}/nullifying-transactions`,
    { nullifiers: owned.map((resource) => resource.nullifierHex) },
    nullifyingSchema,
  );
  const spentTags = new Set(
    spent.flatMap((entry) => entry.nullifiers.map((nullifier) => stripHex(nullifier.tag))),
  );
  return owned
    .filter((resource) => !spentTags.has(stripHex(resource.nullifierHex)))
    .map((resource) => ({
      ...resource.encoded,
      chainId: resource.chainId,
      network: chain.network,
      erc20TokenAddress: resource.erc20TokenAddress,
      forwarder: resource.forwarder,
    }));
}

function toTokenUnits(value: string, decimals: number) {
  return value.includes(".") ? parseUnits(value, decimals) : BigInt(value);
}

export async function estimateFee(network: string, token: TokenRegistry, draft: Parameters) {
  const fee = await postJson(
    `${backendUrl()}/api/v1/transactions/${network}/estimate-fee`,
    { feeToken: token.address, transaction: toWire(draft) },
    feeSchema,
  );
  return (
    toTokenUnits(fee.baseFee, fee.token.decimals) +
    toTokenUnits(fee.percentageFee, fee.token.decimals)
  );
}

export async function submitTransaction(network: string, parameters: Parameters) {
  const { requestId } = await postJson(
    `${backendUrl()}/api/v1/transactions/${network}`,
    toWire(parameters),
    submitSchema,
  );
  return requestId;
}

export function fetchTransaction(requestId: string, signal: AbortSignal) {
  return getJson(`${backendUrl()}/api/v1/transactions/${requestId}`, resultSchema, signal);
}

export async function fetchSwapQuote(
  chain: SupportedChainConfig,
  sell: TokenRegistry,
  buy: TokenRegistry,
  sellAmount: bigint,
  signal: AbortSignal,
): Promise<SwapQuote> {
  const query = new URLSearchParams({
    sell_token: sell.address,
    buy_token: buy.address,
    sell_amount: sellAmount.toString(),
    taker_address: chain.genericCallForwarderAddress,
  });
  const body = await getJson(
    `${backendUrl()}/api/v1/swap/${chain.network}/quote?${query.toString()}`,
    z.unknown(),
    signal,
  );
  const failure = swapErrorSchema.safeParse(body);
  if (failure.success) {
    throw new RouteUnavailableError(failure.data.error.message ?? "No swap quote available");
  }
  return swapQuoteSchema.parse(body);
}

export function parseSwapQuote(payload: unknown) {
  const parsed = swapQuoteSchema.safeParse(payload);
  return parsed.success ? parsed.data : undefined;
}
