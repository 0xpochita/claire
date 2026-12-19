import type { Hash, Hex, Note, PreparedTransaction } from "@0xbow/privacy-pools-v2-sdk";
import { type Address, formatUnits, isAddress, parseUnits, toHex, zeroAddress } from "viem";
import { z } from "zod";

import {
  type ChainConfig,
  NATIVE_TOKEN,
  type NetworkConfig,
  type NetworkName,
  type PrivacyPoolsConfig,
  type TokenConfig,
  type TokenSymbol,
} from "../networks";
import type { RouterRuntime } from "../runtime";
import type { ExecutionStep } from "../types";
import { fetchRelayerFee, getPoolContext, type PoolContext } from "./privacy-pools-session";
import {
  type AdapterQuote,
  type ExecutionContext,
  type ExecutionResult,
  type PaymentIntent,
  type RouteAdapter,
  RouteUnavailableError,
} from "./route-adapter";
import {
  requireBalance,
  simulatedTxHash,
  simulateTransactions,
  SimulationError,
} from "./simulation";

type Steps = AsyncGenerator<ExecutionStep, ExecutionResult>;

type SpendBase = {
  inputCommitments: Hash[];
  amount: Hex;
  tokenId: Address;
};

const POOL_TOKENS: Record<NetworkName, TokenSymbol[]> = {
  testnet: ["ETH", "USDC"],
  mainnet: ["BNB"],
};

const YIELD_TOKENS: Record<NetworkName, TokenSymbol[]> = {
  testnet: [],
  mainnet: ["USDT"],
};

const MINIMUM_DEPOSIT: Partial<Record<TokenSymbol, bigint>> = {
  BNB: parseUnits("0.02", 18),
  USDT: parseUnits("10", 18),
};

const SHIELD_ETA = { min: 600, max: 3600 };
const RELAY_ETA = { min: 30, max: 120 };
const QUOTE_TTL_MS = 60_000;
const SWAP_SLIPPAGE = 0.005;
const MAX_INPUT_NOTES = 5;
const MAX_INPUT_LABELS = 2;

const lifiQuoteSchema = z.object({
  estimate: z.object({
    toAmount: z.coerce.bigint(),
    feeCosts: z.array(z.object({ amountUSD: z.coerce.number() })).optional(),
    gasCosts: z.array(z.object({ amountUSD: z.coerce.number() })).optional(),
  }),
});

function requirePool(network: NetworkConfig) {
  const config = network.privacyPools;
  const chain = config && network.chains[config.chainId];
  if (!config || !chain) {
    throw new RouteUnavailableError("Not on this network");
  }
  return { config, chain };
}

function requireToken(chain: ChainConfig, symbol: TokenSymbol | undefined) {
  const token = symbol && chain.tokens[symbol];
  if (!token) {
    throw new RouteUnavailableError(`${symbol ?? "Token"} is not supported`);
  }
  return token;
}

function requireAddress(value: string | undefined) {
  if (!value || !isAddress(value)) {
    throw new RouteUnavailableError("Enter a valid 0x recipient address");
  }
  return value;
}

function toUsd(amount: bigint, token: TokenConfig, price: number) {
  return Number(formatUnits(amount, token.decimals)) * price;
}

function lifiToken(address: Address) {
  return address.toLowerCase() === NATIVE_TOKEN ? zeroAddress : address;
}

function sumUsd(costs: { amountUSD: number }[] | undefined) {
  return (costs ?? []).reduce((total, cost) => total + cost.amountUSD, 0);
}

function first<T>(options: T[]) {
  const option = options[0];
  if (!option) {
    throw new RouteUnavailableError("No relayer accepted this payment");
  }
  return option;
}

async function quoteSwap(
  runtime: RouterRuntime,
  intent: PaymentIntent,
  config: PrivacyPoolsConfig,
  chain: ChainConfig,
  token: TokenConfig,
  signal: AbortSignal,
) {
  const output = requireToken(chain, intent.outputToken);
  const relaySwaps = config.deployment?.relaySwapsAddress;
  if (!relaySwaps || !intent.outputToken) {
    throw new RouteUnavailableError("Swaps need mainnet");
  }
  const params = new URLSearchParams({
    fromChain: String(chain.chain.id),
    toChain: String(chain.chain.id),
    fromToken: lifiToken(token.address),
    toToken: lifiToken(output.address),
    fromAmount: intent.amount.toString(),
    fromAddress: relaySwaps,
    slippage: String(SWAP_SLIPPAGE),
  });
  const response = await runtime.fetch(`${runtime.endpoints.lifi}/quote?${params}`, { signal });
  if (!response.ok) {
    throw new RouteUnavailableError("No swap route found");
  }
  const { estimate } = lifiQuoteSchema.parse(await response.json());
  return {
    receive: estimate.toAmount,
    receiveToken: intent.outputToken,
    receiveDecimals: output.decimals,
    feeUsd: sumUsd(estimate.feeCosts) + sumUsd(estimate.gasCosts),
    etaSeconds: RELAY_ETA,
    payload: { needsSession: true },
  };
}

async function selectInputs({ sdk, session }: PoolContext, token: Address, target: bigint) {
  await session.discoverNotes();
  const { notes } = await session.exportAccount();
  const candidates = notes
    .filter(
      (note: Note) =>
        note.status === sdk.NoteStatus.ACTIVE && note.tokenId.toLowerCase() === token.toLowerCase(),
    )
    .sort((left, right) => (BigInt(right.value) > BigInt(left.value) ? 1 : -1));
  const labels = new Set<string>();
  const inputs: Hash[] = [];
  let total = 0n;
  for (const note of candidates) {
    if (total >= target || inputs.length === MAX_INPUT_NOTES) {
      break;
    }
    if (!labels.has(note.label) && labels.size === MAX_INPUT_LABELS) {
      continue;
    }
    labels.add(note.label);
    inputs.push(note.commitment);
    total += BigInt(note.value);
  }
  if (total < target) {
    throw new RouteUnavailableError("Not enough approved private balance");
  }
  return inputs;
}

async function* ensureRegistered({ session }: PoolContext): AsyncGenerator<ExecutionStep> {
  if (await session.isKeystoreRegistered()) {
    return;
  }
  yield { id: "sign", label: "Register your private account (2 transactions)" };
  await session.registerKeystore();
}

async function* shield({ session }: PoolContext, token: TokenConfig, amount: bigint): Steps {
  yield { id: "prove", label: "Preparing private deposit" };
  const prepared = await session.prepareDeposit({ tokenId: token.address, value: toHex(amount) });
  yield { id: "confirm", label: "Confirm the deposit in your wallet" };
  const receipt = await session.executeDeposit(prepared);
  return { txHash: receipt.txHash };
}

async function* withdraw(
  { session }: PoolContext,
  base: SpendBase,
  recipient: Address,
  label: string,
): Steps {
  yield { id: "prove", label: "Generating zero-knowledge proof" };
  const prepared = await session.prepareWithdraw({ ...base, recipientAddress: recipient });
  yield { id: "relay", label };
  const receipt = await session.relayWithdraw(first(prepared.relayerOptions));
  return { txHash: receipt.txHash };
}

async function spendBase(
  runtime: RouterRuntime,
  pool: PoolContext,
  config: PrivacyPoolsConfig,
  chain: ChainConfig,
  token: TokenConfig,
  amount: bigint,
): Promise<SpendBase> {
  const fee = await fetchRelayerFee(runtime, config, chain.chain.id, token.address, amount);
  const inputCommitments = await selectInputs(pool, token.address, amount + fee);
  return { inputCommitments, amount: toHex(amount), tokenId: token.address };
}

async function* send(pool: PoolContext, base: SpendBase, recipient: Address): Steps {
  yield { id: "prove", label: "Generating zero-knowledge proof" };
  try {
    const prepared = await pool.session.prepareTransfer({
      ...base,
      recipientDiscoveryData: { evmAddress: recipient },
    });
    yield { id: "relay", label: "Relaying private transfer inside the pool" };
    const result = await pool.session.relayTransfer(first(prepared.relayOptions));
    return { txHash: result.txReceipt.txHash };
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "RecipientViewingKeyUnregistered") {
      throw error;
    }
  }
  return yield* withdraw(
    pool,
    base,
    recipient,
    "Recipient has no private account, withdrawing privately to their address",
  );
}

async function* swap(
  pool: PoolContext,
  token: TokenConfig,
  output: TokenConfig,
  amount: bigint,
  recipient: Address,
): Steps {
  yield { id: "prove", label: "Finding approved private notes" };
  const inputCommitments = await selectInputs(pool, token.address, amount);
  const quote = await pool.session.prepareSwapQuote({
    relayerInfo: pool.relayer,
    amount: toHex(amount),
    tokenId: token.address,
    outputToken: output.address,
    recipientAddress: recipient,
    slippage: SWAP_SLIPPAGE,
    extraGas: false,
  });
  if (BigInt(quote.minOutputAmount) <= 0n) {
    throw new RouteUnavailableError("Swap quote has no minimum output");
  }
  yield { id: "relay", label: "Proving and relaying private swap" };
  const receipt = await pool.session.relayWithdrawAndSwap({
    inputCommitments,
    amount: toHex(amount),
    tokenId: token.address,
    recipientAddress: recipient,
    outputToken: output.address,
    minOutputAmount: quote.minOutputAmount,
    swapCalldata: quote.swapCalldata,
    selectedQuote: quote.selectedQuote,
    swapTarget: quote.swapTarget,
    approvalAddress: quote.approvalAddress,
    dustRecipient: quote.dustRecipient,
  });
  return { txHash: receipt.txHash };
}

function requireVault({ sdk, session }: PoolContext, token: TokenConfig) {
  const vault = session instanceof sdk.EvmPoolSession ? session.yieldFor(token.address) : undefined;
  if (!vault) {
    throw new RouteUnavailableError("Yield vault unavailable");
  }
  return vault;
}

async function prepareYield(pool: PoolContext, token: TokenConfig, amount: bigint) {
  const vault = requireVault(pool, token);
  const sized = await vault.deposit.sizeSharesForBudget(amount);
  return vault.deposit.prepareYieldDeposit({
    value: sized.shares,
    maxUnderlyingIn: sized.maxUnderlyingIn,
  });
}

async function* depositYield(
  { publicClient, walletClient, account }: ExecutionContext,
  pool: PoolContext,
  chain: ChainConfig,
  token: TokenConfig,
  amount: bigint,
): Steps {
  requireVault(pool, token);
  yield { id: "prove", label: "Preparing private vault deposit" };
  const prepared = await prepareYield(pool, token, amount);
  const wallet = walletClient(chain.chain, account);
  const client = publicClient(chain.chain);
  const submit = async (tx: { to: Address; data: Hex; value: Hex }) => {
    const hash = await wallet.sendTransaction({
      to: tx.to,
      data: tx.data,
      value: BigInt(tx.value),
    });
    await client.waitForTransactionReceipt({ hash });
    return hash;
  };
  for (const approval of prepared.approvalTxs) {
    yield { id: "approve", label: "Approve the vault to use your tokens" };
    await submit(approval);
  }
  yield { id: "confirm", label: "Confirm the vault deposit in your wallet" };
  return { txHash: await submit(prepared.depositTx) };
}

function toCall(label: string, tx: PreparedTransaction) {
  return { label, to: tx.to, data: tx.data, value: BigInt(tx.value) };
}

async function* simulateDeposit(
  intent: PaymentIntent,
  context: ExecutionContext,
  chain: ChainConfig,
  token: TokenConfig,
  checks: string[],
): AsyncGenerator<ExecutionStep> {
  yield { id: "prove", label: `Simulating: checking ${intent.token} balance` };
  const { account } = context;
  checks.push(
    await requireBalance(context, chain.chain, account, token, intent.amount, intent.token),
  );
  yield { id: "prove", label: "Simulating: generating deposit proof with a throwaway key" };
  const pool = await getPoolContext(context, chain, account, "simulate");
  const prepared =
    intent.kind === "yield"
      ? await prepareYield(pool, token, intent.amount)
      : await pool.session.prepareDeposit({ tokenId: token.address, value: toHex(intent.amount) });
  checks.push("Deposit proof generated with a throwaway key, no wallet signature requested");
  yield { id: "confirm", label: "Simulating: approvals and deposit on-chain" };
  checks.push(
    ...(await simulateTransactions(context, chain.chain, account, [
      ...prepared.approvalTxs.map((tx) => toCall(`Approve ${intent.token}`, tx)),
      toCall(intent.kind === "yield" ? "Vault deposit" : "Entrypoint deposit", prepared.depositTx),
    ])),
  );
  checks.push("Private account registration skipped in simulation");
}

async function* simulateSpend(
  intent: PaymentIntent,
  context: ExecutionContext,
  config: PrivacyPoolsConfig,
  chain: ChainConfig,
  token: TokenConfig,
  checks: string[],
): AsyncGenerator<ExecutionStep> {
  const { account, signal } = context;
  const recipient =
    intent.kind === "send" || intent.recipient ? requireAddress(intent.recipient) : account;
  checks.push(`Recipient ${recipient} is a valid address`);
  yield { id: "relay", label: "Simulating: fetching relayer fee quote" };
  const fee = await fetchRelayerFee(
    context,
    config,
    chain.chain.id,
    token.address,
    intent.amount,
    signal,
  );
  if (fee >= intent.amount) {
    throw new SimulationError(
      `Relayer fee ${formatUnits(fee, token.decimals)} ${intent.token} exceeds the amount`,
    );
  }
  checks.push(`Relayer fee is ${formatUnits(fee, token.decimals)} ${intent.token}`);
  if (intent.kind === "swap") {
    yield { id: "relay", label: "Simulating: fetching swap route" };
    const swapQuote = await quoteSwap(context, intent, config, chain, token, signal);
    if (swapQuote.receive <= 0n) {
      throw new SimulationError("Swap route returns nothing");
    }
    checks.push(
      `Swap route returns ${formatUnits(swapQuote.receive, swapQuote.receiveDecimals)} ${swapQuote.receiveToken}`,
    );
  }
  checks.push(
    "Private balance, ASP approval, proof and relay skipped in simulation (needs your private account signature)",
  );
}

async function* simulate(intent: PaymentIntent, context: ExecutionContext): Steps {
  const { config, chain } = requirePool(context.network);
  const token = requireToken(chain, intent.token);
  const checks: string[] = [];
  if (intent.kind === "shield" || intent.kind === "yield") {
    yield* simulateDeposit(intent, context, chain, token, checks);
  } else {
    yield* simulateSpend(intent, context, config, chain, token, checks);
  }
  return {
    txHash: simulatedTxHash(`privacy-pools:${intent.kind}`),
    simulated: true,
    checks,
  };
}

export const privacyPoolsAdapter: RouteAdapter = {
  id: "privacy-pools",
  quoteTimeoutMs: 20_000,
  unsupportedReason(intent, { network }) {
    const config = network.privacyPools;
    const chain = config && network.chains[config.chainId];
    if (!config || !chain) {
      return "Not on this network";
    }
    if (intent.chainId !== config.chainId) {
      return "Not on this chain";
    }
    if (intent.kind === "swap" && !config.swaps) {
      return "Swaps need mainnet";
    }
    if (intent.kind === "yield" && !config.yield) {
      return "Yield needs mainnet";
    }
    const tokens = intent.kind === "yield" ? YIELD_TOKENS : POOL_TOKENS;
    if (!tokens[network.name].includes(intent.token)) {
      return `${intent.token} is not supported`;
    }
    if (
      intent.kind === "swap" &&
      (!intent.outputToken ||
        intent.outputToken === intent.token ||
        !chain.tokens[intent.outputToken])
    ) {
      return "Pick a different output token";
    }
    if (intent.recipient && !isAddress(intent.recipient)) {
      return "Recipient must be a 0x address";
    }
    return null;
  },
  async quote(intent, context): Promise<AdapterQuote> {
    const { network, signal } = context;
    const { config, chain } = requirePool(network);
    const token = requireToken(chain, intent.token);
    const minimum = MINIMUM_DEPOSIT[intent.token];
    const isDeposit = intent.kind === "shield" || intent.kind === "yield";
    if (isDeposit && minimum !== undefined && intent.amount < minimum) {
      throw new RouteUnavailableError(
        `Minimum deposit is ${formatUnits(minimum, token.decimals)} ${intent.token}`,
      );
    }
    const base = { chain, expiresAt: Date.now() + QUOTE_TTL_MS };
    if (isDeposit) {
      return {
        ...base,
        receive: intent.amount,
        receiveToken: intent.token,
        receiveDecimals: token.decimals,
        feeUsd: 0,
        etaSeconds: SHIELD_ETA,
      };
    }
    if (intent.kind === "swap") {
      return { ...base, ...(await quoteSwap(context, intent, config, chain, token, signal)) };
    }
    const fee = await fetchRelayerFee(
      context,
      config,
      chain.chain.id,
      token.address,
      intent.amount,
      signal,
    );
    return {
      ...base,
      receive: intent.amount,
      receiveToken: intent.token,
      receiveDecimals: token.decimals,
      feeUsd: toUsd(fee, token, context.priceOf(intent.token)),
      etaSeconds: RELAY_ETA,
    };
  },
  async *execute(intent, _quote, context) {
    if (context.mode === "simulate") {
      return yield* simulate(intent, context);
    }
    const { network, account, signal } = context;
    const { config, chain } = requirePool(network);
    const token = requireToken(chain, intent.token);
    await context.switchChain(chain.chain);
    yield { id: "sign", label: "Sign to unlock your private account" };
    const pool = await getPoolContext(context, chain, account, "live");
    signal.throwIfAborted();
    yield* ensureRegistered(pool);
    signal.throwIfAborted();
    switch (intent.kind) {
      case "shield":
        return yield* shield(pool, token, intent.amount);
      case "yield":
        return yield* depositYield(context, pool, chain, token, intent.amount);
      case "swap":
        return yield* swap(
          pool,
          token,
          requireToken(chain, intent.outputToken),
          intent.amount,
          intent.recipient ? requireAddress(intent.recipient) : account,
        );
      case "send":
        return yield* send(
          pool,
          await spendBase(context, pool, config, chain, token, intent.amount),
          requireAddress(intent.recipient),
        );
      case "unshield":
        return yield* withdraw(
          pool,
          await spendBase(context, pool, config, chain, token, intent.amount),
          intent.recipient ? requireAddress(intent.recipient) : account,
          "Relaying private withdrawal",
        );
    }
  },
};
