import type * as AnomaSdk from "@anomaorg/anoma-app-sdk";
import type {
  Parameters,
  Permit2Data,
  Receiver,
  ResolvedParameters,
  SupportedChainConfig,
  TokenRegistry,
  UserKeyring,
} from "@anomaorg/anoma-app-sdk";
import {
  type Address,
  bytesToBigInt,
  encodeFunctionData,
  erc20Abi,
  formatUnits,
  getAddress,
  type Hex,
  hexToBytes,
  isAddress,
} from "viem";

import { PUBLIC_ENV } from "@/config/env";
import type { ChainConfig, NetworkConfig, TokenSymbol } from "@/config/networks";
import { getPublicClient, getWalletClient, switchChain } from "@/features/wallet";

import {
  deriveKeyring,
  estimateFee,
  fetchSwapQuote,
  fetchTransaction,
  getAnomaChain,
  loadAnomaSdk,
  loadResources,
  parseSwapQuote,
  readKeyring,
  submitTransaction,
} from "./anomapay-session";
import {
  type ExecutionContext,
  type ExecutionResult,
  type ExecutionStep,
  type PaymentIntent,
  type RouteAdapter,
  RouteUnavailableError,
} from "./route-adapter";
import { requireBalance, simulatedTxHash, simulateTransactions } from "./simulation";

const PERMIT2: Address = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
const ESTIMATED_FEE_BPS = 20n;
const MAX_FEE_DIVISOR = 10n;
const ETA_SECONDS = { min: 60, max: 180 };
const QUOTE_TTL_MS = 60_000;
const PERMIT_TTL_SECONDS = 1800;
const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 600_000;
const ANOMA_KINDS = ["shield", "send", "unshield", "swap"] as const;
const ANOMA_TOKENS = ["USDC", "USDT"] as const;

const PERMIT_TYPES = {
  PermitWitnessTransferFrom: [
    { name: "permitted", type: "TokenPermissions" },
    { name: "spender", type: "address" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
    { name: "witness", type: "Witness" },
  ],
  TokenPermissions: [
    { name: "token", type: "address" },
    { name: "amount", type: "uint256" },
  ],
  Witness: [{ name: "actionTreeRoot", type: "bytes32" }],
} as const;

type AnomaKind = (typeof ANOMA_KINDS)[number];

type Plan =
  | { kind: "shield" }
  | { kind: "send"; payAddress: string }
  | { kind: "unshield"; address: Address }
  | { kind: "swap"; output: TokenRegistry };

type PrivatePlan = Exclude<Plan, { kind: "shield" }>;

type TransferPlan = Exclude<PrivatePlan, { kind: "swap" }>;

type Target = { chain: ChainConfig; name: string };

type Session = {
  sdk: typeof AnomaSdk;
  chain: SupportedChainConfig;
  token: TokenRegistry;
  plan: Plan;
};

function isAnomaKind(kind: PaymentIntent["kind"]): kind is AnomaKind {
  return ANOMA_KINDS.some((candidate) => candidate === kind);
}

function isAnomaToken(token: TokenSymbol | undefined): token is TokenSymbol {
  return ANOMA_TOKENS.some((candidate) => candidate === token);
}

function findTarget(intent: PaymentIntent, network: NetworkConfig): Target | string {
  const anoma = network.anomaPay;
  const chain = anoma ? network.chains[anoma.chainId] : undefined;
  if (!anoma || !chain) {
    return "Not available on this network";
  }
  if (intent.chainId !== anoma.chainId) {
    return `AnomaPay runs on ${chain.chain.name}`;
  }
  return { chain, name: chain.chain.name };
}

function requireTarget(intent: PaymentIntent, network: NetworkConfig) {
  const target = findTarget(intent, network);
  if (typeof target === "string") {
    throw new RouteUnavailableError(target);
  }
  return target;
}

function findToken(chain: SupportedChainConfig, config: ChainConfig, symbol?: TokenSymbol) {
  const address = symbol ? config.tokens[symbol]?.address : undefined;
  const token = chain.tokens.find(
    (entry) => address && entry.address.toLowerCase() === address.toLowerCase(),
  );
  if (!token) {
    throw new RouteUnavailableError(`AnomaPay does not list ${symbol ?? "this token"}`);
  }
  return token;
}

function resolvePlan(
  sdk: typeof AnomaSdk,
  intent: PaymentIntent,
  chain: SupportedChainConfig,
  config: ChainConfig,
  account?: Address,
): Plan {
  const recipient = intent.recipient?.trim();
  if (intent.kind === "shield") {
    return { kind: "shield" };
  }
  if (intent.kind === "swap") {
    return { kind: "swap", output: findToken(chain, config, intent.outputToken) };
  }
  if (recipient && isAddress(recipient)) {
    return { kind: "unshield", address: getAddress(recipient) };
  }
  if (intent.kind === "send" && recipient) {
    if (!sdk.isValidPayAddress(recipient)) {
      throw new RouteUnavailableError("Recipient is not an AnomaPay Pay Address");
    }
    return { kind: "send", payAddress: recipient };
  }
  if (intent.kind === "unshield" && account) {
    return { kind: "unshield", address: account };
  }
  throw new RouteUnavailableError("Enter a recipient");
}

async function openSession(intent: PaymentIntent, target: Target, account?: Address) {
  const sdk = await loadAnomaSdk();
  const chain = await getAnomaChain(target.chain);
  const token = findToken(chain, target.chain, intent.token);
  const plan = resolvePlan(sdk, intent, chain, target.chain, account);
  return { sdk, chain, token, plan } satisfies Session;
}

function estimatedFee(amount: bigint) {
  return (amount * ESTIMATED_FEE_BPS) / 10_000n;
}

function toBase64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes));
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

function readPermit2Allowance(target: Target, token: TokenRegistry, account: Address) {
  return getPublicClient(target.chain.chain).readContract({
    address: token.address,
    abi: erc20Abi,
    functionName: "allowance",
    args: [account, PERMIT2],
  });
}

async function ensurePermit2Allowance(
  target: Target,
  token: TokenRegistry,
  account: Address,
  amount: bigint,
) {
  const client = getPublicClient(target.chain.chain);
  const allowance = await readPermit2Allowance(target, token, account);
  if (allowance >= amount) {
    return;
  }
  const hash = await getWalletClient(target.chain.chain).writeContract({
    address: token.address,
    abi: erc20Abi,
    functionName: "approve",
    args: [PERMIT2, amount],
  });
  await client.waitForTransactionReceipt({ hash });
}

async function signPermit(
  target: Target,
  chain: SupportedChainConfig,
  token: TokenRegistry,
  amount: bigint,
  actionTreeRoot: string,
): Promise<Permit2Data> {
  const nonceBytes = crypto.getRandomValues(new Uint8Array(32));
  const deadline = Math.floor(Date.now() / 1000) + PERMIT_TTL_SECONDS;
  const root: Hex = `0x${actionTreeRoot.replace(/^0x/, "")}`;
  const signature = await getWalletClient(target.chain.chain).signTypedData({
    domain: { name: "Permit2", chainId: chain.chainId, verifyingContract: PERMIT2 },
    types: PERMIT_TYPES,
    primaryType: "PermitWitnessTransferFrom",
    message: {
      permitted: { token: token.address, amount },
      spender: chain.forwarderAddress,
      nonce: bytesToBigInt(nonceBytes),
      deadline: BigInt(deadline),
      witness: { actionTreeRoot: root },
    },
  });
  return {
    deadline,
    nonce: toBase64(nonceBytes),
    signature: toBase64(hexToBytes(signature)),
  };
}

async function withFee(
  network: string,
  token: TokenRegistry,
  amount: bigint,
  build: (fee: bigint) => ResolvedParameters,
  keyring: UserKeyring,
  sdk: typeof AnomaSdk,
) {
  const fee = await estimateFee(network, token, new sdk.PayloadBuilder(build(0n)).build());
  if (fee * MAX_FEE_DIVISOR > amount) {
    throw new Error("AnomaPay fee is too high for this amount");
  }
  return new sdk.PayloadBuilder(build(fee))
    .withAuthorization(keyring.authorityKeyPair.privateKey)
    .build();
}

function toReceiver(
  sdk: typeof AnomaSdk,
  plan: TransferPlan,
  amount: bigint,
  token: TokenRegistry,
): Receiver {
  if (plan.kind === "send") {
    return {
      type: "AnomaAddress",
      userPublicKeys: sdk.decodePayAddress(plan.payAddress),
      quantity: amount,
      token,
    };
  }
  return { type: "EvmAddress", address: plan.address, quantity: amount, token };
}

async function buildPrivateParameters(
  session: Session,
  plan: PrivatePlan,
  keyring: UserKeyring,
  amount: bigint,
  quotePayload: unknown,
  signal: AbortSignal,
) {
  const { sdk, chain, token } = session;
  const builder = await sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
  const resources = await loadResources(sdk, keyring, chain);

  if (plan.kind === "swap") {
    const cached = parseSwapQuote(quotePayload);
    const quote =
      cached && cached.expiry * 1000 > Date.now()
        ? cached
        : await fetchSwapQuote(chain, token, plan.output, amount, signal);
    const calls = sdk.buildSwapCalls({
      tokenA: token.address,
      tokenB: plan.output.address,
      sellAmount: amount,
      minBuyAmount: quote.minBuyAmount,
      txData: quote.tx.data,
      destinationAddress: quote.tx.to,
      txAmount: quote.tx.value,
      approvalTarget: quote.approvalTarget,
    });
    const resolver = new sdk.SwapResolver(builder, keyring, chain);
    return withFee(
      chain.network,
      token,
      amount,
      (fee) =>
        resolver.resolve({
          senderResources: resources,
          tokenA: token,
          tokenB: plan.output,
          swapAmount: amount,
          minBuyAmount: quote.minBuyAmount,
          calls,
          fee,
        }),
      keyring,
      sdk,
    );
  }

  const receiver = toReceiver(sdk, plan, amount, token);
  return withFee(
    chain.network,
    token,
    amount,
    (fee) => {
      const resolver = new sdk.ParametersDraftResolver(
        builder,
        sdk.getUserPublicKeysFromKeyring(keyring),
        keyring.nullifierKeyPair.nk,
        chain,
      ).addReceiver(receiver);
      if (fee > 0n) {
        resolver.addReceiver({
          type: "AnomaAddress",
          userPublicKeys: chain.feePublicKeys,
          quantity: fee,
          token,
        });
      }
      return resolver.build(resources);
    },
    keyring,
    sdk,
  );
}

async function* awaitTransaction(
  requestId: string,
  target: Target,
  signal: AbortSignal,
): AsyncGenerator<ExecutionStep, Hex> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let relayed = false;
  while (Date.now() < deadline) {
    await wait(POLL_INTERVAL_MS, signal);
    const result = await fetchTransaction(requestId, signal);
    const status = result.status.toLowerCase();
    if (status === "failed") {
      throw new Error(result.error ?? "AnomaPay transaction failed");
    }
    if (result.transactionHash) {
      return result.transactionHash;
    }
    if (!relayed && (status === "broadcast" || status === "submitted" || status === "proven")) {
      relayed = true;
      yield { id: "relay", label: `Relaying to ${target.name}` };
    }
  }
  throw new Error("AnomaPay proving timed out");
}

function stepLabel(plan: PrivatePlan, target: Target) {
  if (plan.kind === "send") {
    return "Signing private transfer";
  }
  if (plan.kind === "unshield") {
    return `Signing unshield to ${plan.address.slice(0, 6)}…${plan.address.slice(-4)}`;
  }
  return `Signing private swap on ${target.name}`;
}

function planCheck(plan: Plan, target: Target) {
  if (plan.kind === "shield") {
    return `Shield deposits into AnomaPay on ${target.name}`;
  }
  if (plan.kind === "send") {
    return "Recipient is a valid AnomaPay Pay Address";
  }
  if (plan.kind === "unshield") {
    return `Unshield pays out to ${plan.address}`;
  }
  return `AnomaPay lists ${plan.output.symbol} as the swap output`;
}

async function* simulateExecution(
  intent: PaymentIntent,
  context: ExecutionContext,
): AsyncGenerator<ExecutionStep, ExecutionResult> {
  const target = requireTarget(intent, context.network);
  const { account, signal } = context;
  yield { id: "sign", label: "Simulating: loading AnomaPay configuration" };
  const { chain, token, plan } = await openSession(intent, target, account);
  const checks = [
    `AnomaPay backend enables ${target.name} (chain ${chain.chainId}) and lists ${token.symbol}`,
    planCheck(plan, target),
    "AnomaPay key signature skipped in simulation",
  ];
  signal.throwIfAborted();

  if (plan.kind === "shield") {
    const funding = target.chain.tokens[intent.token];
    if (!funding) {
      throw new RouteUnavailableError(`${intent.token} is not configured on ${target.name}`);
    }
    yield { id: "approve", label: `Simulating: checking ${intent.token} balance` };
    checks.push(
      await requireBalance(target.chain.chain, account, funding, intent.amount, intent.token),
    );
    yield { id: "approve", label: `Simulating: checking ${intent.token} allowance for Permit2` };
    const allowance = await readPermit2Allowance(target, token, account);
    if (allowance >= intent.amount) {
      checks.push("Permit2 allowance already covers the deposit");
    } else {
      yield { id: "approve", label: `Simulating: approving ${intent.token} for Permit2` };
      checks.push(
        ...(await simulateTransactions(target.chain.chain, account, [
          {
            label: `Approve ${intent.token} for Permit2`,
            to: token.address,
            data: encodeFunctionData({
              abi: erc20Abi,
              functionName: "approve",
              args: [PERMIT2, intent.amount],
            }),
          },
        ])),
      );
    }
    checks.push("Permit2 signature and mint submission skipped in simulation");
  } else {
    if (plan.kind === "swap") {
      yield { id: "prove", label: `Simulating: fetching a fresh ${intent.token} swap quote` };
      const swap = await fetchSwapQuote(chain, token, plan.output, intent.amount, signal);
      checks.push(
        `Swap quote returns at least ${formatUnits(swap.minBuyAmount, plan.output.decimals)} ${plan.output.symbol}`,
      );
    }
    checks.push(
      "Shielded balance, fee estimate and transfer submission skipped in simulation (need AnomaPay keys)",
    );
  }

  return { txHash: simulatedTxHash(`anomapay-${intent.kind}`), simulated: true, checks };
}

export const anomaPayAdapter: RouteAdapter = {
  id: "anomapay",
  unsupportedReason: (intent, network) => {
    if (!PUBLIC_ENV.NEXT_PUBLIC_ANOMA_BACKEND_URL) {
      return "Backend access pending";
    }
    const target = findTarget(intent, network);
    if (typeof target === "string") {
      return target;
    }
    if (!isAnomaKind(intent.kind)) {
      return "Yield is not supported";
    }
    if (!isAnomaToken(intent.token) || !target.chain.tokens[intent.token]) {
      return "AnomaPay supports USDC and USDT";
    }
    if (
      intent.kind === "swap" &&
      (!isAnomaToken(intent.outputToken) ||
        intent.outputToken === intent.token ||
        !target.chain.tokens[intent.outputToken])
    ) {
      return "AnomaPay swaps between USDC and USDT";
    }
    if (intent.kind !== "shield" && !PUBLIC_ENV.NEXT_PUBLIC_ANOMA_INDEXER_URL) {
      return "Indexer access pending";
    }
    return null;
  },
  quote: async (intent, context) => {
    const target = requireTarget(intent, context.network);
    const { chain, token, plan } = await openSession(intent, target, intent.account);
    const feeUsd =
      plan.kind === "shield" ? 0 : Number(formatUnits(estimatedFee(intent.amount), token.decimals));
    const base = {
      etaSeconds: ETA_SECONDS,
      expiresAt: Date.now() + QUOTE_TTL_MS,
      chain: target.chain,
      feeUsd,
    };
    if (plan.kind === "swap" && intent.outputToken) {
      const swap = await fetchSwapQuote(chain, token, plan.output, intent.amount, context.signal);
      return {
        ...base,
        receive: swap.minBuyAmount,
        receiveToken: intent.outputToken,
        receiveDecimals: plan.output.decimals,
        expiresAt: Math.min(base.expiresAt, swap.expiry * 1000),
        payload: swap,
      };
    }
    return {
      ...base,
      receive: intent.amount,
      receiveToken: intent.token,
      receiveDecimals: token.decimals,
    };
  },
  async *execute(intent, quote, context) {
    if (context.mode === "simulate") {
      return yield* simulateExecution(intent, context);
    }
    const target = requireTarget(intent, context.network);
    const { account, signal } = context;
    const session = await openSession(intent, target, account);
    const { sdk, chain, token, plan } = session;
    signal.throwIfAborted();

    let keyring = readKeyring(sdk, account);
    if (!keyring) {
      yield { id: "sign", label: "Unlocking your AnomaPay keys" };
      keyring = await deriveKeyring(sdk, account, target.chain);
    }

    let parameters: Parameters;
    if (plan.kind === "shield") {
      yield { id: "approve", label: `Switching wallet to ${target.name}` };
      await switchChain(target.chain.chain);
      yield { id: "approve", label: `Checking ${intent.token} allowance for Permit2` };
      await ensurePermit2Allowance(target, token, account, intent.amount);
      yield { id: "sign", label: "Signing the Permit2 deposit" };
      const builder = await sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
      const mint = builder.client.createMintResources({
        userAddress: account,
        forwarderAddress: chain.forwarderAddress,
        token: token.address,
        quantity: intent.amount,
        keyring,
      });
      const permit = await signPermit(
        target,
        chain,
        token,
        intent.amount,
        mint.actionTree.toWitness(),
      );
      parameters = builder.buildMintParameters(mint, permit, account, token.address, keyring);
    } else {
      yield { id: "sign", label: stepLabel(plan, target) };
      parameters = await buildPrivateParameters(
        session,
        plan,
        keyring,
        intent.amount,
        quote.payload,
        signal,
      );
    }

    signal.throwIfAborted();
    yield { id: "prove", label: "Proving on the AnomaPay backend" };
    const requestId = await submitTransaction(chain.network, parameters);
    const txHash = yield* awaitTransaction(requestId, target, signal);
    yield { id: "confirm", label: `Confirming on ${target.name}` };
    await getPublicClient(target.chain.chain).waitForTransactionReceipt({ hash: txHash });
    return { txHash };
  },
};
