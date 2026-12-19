import type { ZamaSDK } from "@zama-fhe/sdk";
import {
  type Address,
  encodeFunctionData,
  erc20Abi,
  getAddress,
  isAddress,
  parseAbi,
  zeroHash,
} from "viem";

import { type NetworkConfig, ZAMA_CHAIN } from "../networks";
import type { RouterRuntime } from "../runtime";
import type { ExecutionStep } from "../types";
import type { ExecutionResult, PaymentIntent, RouteAdapter } from "./route-adapter";
import {
  requireBalance,
  simulatedTxHash,
  simulateTransactions,
  SimulationError,
} from "./simulation";

const ZAMA_DECIMALS = 6;
const CONFIDENTIAL_USDC: Address = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const QUOTE_TTL_MS = 60_000;
const WRAPPER_ABI = parseAbi([
  "function wrap(address to, uint256 amount)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
]);

const ETA_SECONDS = {
  shield: { min: 15, max: 40 },
  send: { min: 15, max: 40 },
  unshield: { min: 30, max: 90 },
};

type ZamaKind = keyof typeof ETA_SECONDS;

type ZamaSession = { account: Address; sdk: ZamaSDK };

type Emit = (step: ExecutionStep) => void;

const sessions = new WeakMap<object, Promise<ZamaSession>>();

function isZamaKind(kind: PaymentIntent["kind"]): kind is ZamaKind {
  return kind in ETA_SECONDS;
}

function toZamaUnits(intent: PaymentIntent, network: NetworkConfig) {
  const decimals = network.chains[intent.chainId]?.tokens[intent.token]?.decimals ?? ZAMA_DECIMALS;
  const amount =
    decimals >= ZAMA_DECIMALS
      ? intent.amount / 10n ** BigInt(decimals - ZAMA_DECIMALS)
      : intent.amount * 10n ** BigInt(ZAMA_DECIMALS - decimals);
  if (amount <= 0n) {
    throw new Error("Amount is below the 6 decimal precision of cUSDC");
  }
  return amount;
}

function toRecipient(recipient: string | undefined) {
  if (!recipient || !isAddress(recipient)) {
    throw new Error("Zama sends need a 0x recipient address");
  }
  return getAddress(recipient);
}

async function createSession(runtime: RouterRuntime, account: Address): Promise<ZamaSession> {
  const [{ ZamaSDK }, { web }, { createConfig }, { bscTestnet }] = await Promise.all([
    import("@zama-fhe/sdk"),
    import("@zama-fhe/sdk/web"),
    import("@zama-fhe/sdk/viem"),
    import("@zama-fhe/sdk/chains"),
  ]);
  const chain = { ...bscTestnet, network: runtime.endpoints.rpc(bscTestnet.id) };
  const config = createConfig({
    chains: [chain],
    publicClient: runtime.publicClient(ZAMA_CHAIN.chain),
    walletClient: runtime.walletClient(ZAMA_CHAIN.chain, account),
    relayers: { [chain.id]: web() },
    runtime: { singleThread: true },
  });
  return { account, sdk: new ZamaSDK(config) };
}

async function getSdk(runtime: RouterRuntime, account: Address) {
  const current = await sessions.get(runtime.cacheScope)?.catch(() => undefined);
  if (current?.account === account) {
    return current.sdk;
  }
  current?.sdk.terminate();
  const next = createSession(runtime, account);
  sessions.set(runtime.cacheScope, next);
  return (await next).sdk;
}

async function* track<T>(run: (emit: Emit) => Promise<T>): AsyncGenerator<ExecutionStep, T> {
  const queue: ExecutionStep[] = [];
  let wake = () => {};
  let done = false;
  const task = run((step) => {
    queue.push(step);
    wake();
  }).finally(() => {
    done = true;
    wake();
  });
  task.catch(() => undefined);
  for (;;) {
    const step = queue.shift();
    if (step) {
      yield step;
      continue;
    }
    if (done) {
      return await task;
    }
    await new Promise<void>((resolve) => {
      wake = resolve;
    });
  }
}

async function runZama(
  runtime: RouterRuntime,
  kind: ZamaKind,
  amount: bigint,
  recipient: Address | undefined,
  account: Address,
  emit: Emit,
) {
  emit({ id: "approve", label: "Switching wallet to BSC testnet" });
  await runtime.switchChain(ZAMA_CHAIN.chain);
  const sdk = await getSdk(runtime, account);
  const token = sdk.createWrappedToken(CONFIDENTIAL_USDC);

  if (kind === "shield") {
    emit({ id: "approve", label: "Approving USDC on BSC testnet" });
    const result = await token.shield(amount, {
      onApprovalSubmitted: () => emit({ id: "sign", label: "Wrapping USDC into cUSDC" }),
      onShieldSubmitted: () => emit({ id: "confirm", label: "Confirming on BSC testnet" }),
    });
    return { txHash: result.txHash };
  }

  emit({ id: "sign", label: "Authorizing balance decryption" });
  await sdk.permits.grantPermit([CONFIDENTIAL_USDC]);

  if (kind === "send" && recipient) {
    emit({ id: "sign", label: "Encrypting amount" });
    const result = await token.confidentialTransfer(recipient, amount, {
      onEncryptComplete: () => emit({ id: "sign", label: "Signing confidential transfer" }),
      onTransferSubmitted: () => emit({ id: "confirm", label: "Confirming on BSC testnet" }),
    });
    return { txHash: result.txHash };
  }

  emit({ id: "sign", label: "Requesting unwrap" });
  const result = await token.unshield(amount, {
    onUnwrapSubmitted: () => emit({ id: "relay", label: "Waiting for unwrap on BSC testnet" }),
    onFinalizing: () => emit({ id: "prove", label: "Decrypting amount and finalizing" }),
    onFinalizeSubmitted: () => emit({ id: "confirm", label: "Confirming on BSC testnet" }),
  });
  return { txHash: result.txHash };
}

async function* simulateZama(
  runtime: RouterRuntime,
  kind: ZamaKind,
  amount: bigint,
  recipient: Address | undefined,
  account: Address,
): AsyncGenerator<ExecutionStep, ExecutionResult> {
  const { chain, tokens } = ZAMA_CHAIN;
  const checks: string[] = [];

  if (kind === "shield") {
    const usdc = tokens.USDC;
    if (!usdc) {
      throw new Error("USDC is not configured on BSC testnet");
    }
    yield { id: "approve", label: "Simulating: checking USDC balance on BSC testnet" };
    checks.push(await requireBalance(runtime, chain, account, usdc, amount, "USDC"));
    yield { id: "sign", label: "Simulating: approving and wrapping USDC into cUSDC" };
    checks.push(
      ...(await simulateTransactions(runtime, chain, account, [
        {
          label: "Approve USDC",
          to: usdc.address,
          data: encodeFunctionData({
            abi: erc20Abi,
            functionName: "approve",
            args: [CONFIDENTIAL_USDC, amount],
          }),
        },
        {
          label: "Wrap USDC into cUSDC",
          to: CONFIDENTIAL_USDC,
          data: encodeFunctionData({
            abi: WRAPPER_ABI,
            functionName: "wrap",
            args: [account, amount],
          }),
        },
      ])),
    );
    return { txHash: simulatedTxHash(`zama-${kind}`), simulated: true, checks };
  }

  yield { id: "sign", label: "Simulating: reading confidential cUSDC balance" };
  const handle = await runtime.publicClient(chain).readContract({
    address: CONFIDENTIAL_USDC,
    abi: WRAPPER_ABI,
    functionName: "confidentialBalanceOf",
    args: [account],
  });
  if (handle === zeroHash) {
    throw new SimulationError("No cUSDC balance: shield USDC before sending or unshielding");
  }
  checks.push("cUSDC balance exists; amount is encrypted so the exact balance check is skipped");

  if (kind === "send" && recipient) {
    yield { id: "sign", label: "Simulating: validating recipient" };
    checks.push(`Recipient ${recipient} is a valid address`);
    checks.push(
      "Decryption permit, amount encryption and confidential transfer skipped in simulation",
    );
  } else {
    checks.push("Decryption permit, unwrap request and finalize skipped in simulation");
  }
  return { txHash: simulatedTxHash(`zama-${kind}`), simulated: true, checks };
}

export const zamaAdapter: RouteAdapter = {
  id: "zama",
  unsupportedReason: (intent, { network }) => {
    if (intent.kind === "swap") {
      return "Swaps are not supported";
    }
    if (!isZamaKind(intent.kind)) {
      return "Yield is not supported";
    }
    if (intent.chainId !== network.zama.chainId || intent.token !== "USDC") {
      return "Zama runs on BSC testnet with USDC";
    }
    return null;
  },
  quote: async (intent, context) => {
    if (!isZamaKind(intent.kind)) {
      throw new Error("Zama supports shield, send and unshield");
    }
    return {
      receive: toZamaUnits(intent, context.network),
      receiveToken: "USDC",
      receiveDecimals: ZAMA_DECIMALS,
      feeUsd: 0,
      etaSeconds: ETA_SECONDS[intent.kind],
      expiresAt: Date.now() + QUOTE_TTL_MS,
      chain: ZAMA_CHAIN,
    };
  },
  async *execute(intent, _quote, context) {
    const { kind } = intent;
    if (!isZamaKind(kind)) {
      throw new Error("Zama supports shield, send and unshield");
    }
    const amount = toZamaUnits(intent, context.network);
    const recipient = kind === "send" ? toRecipient(intent.recipient) : undefined;
    context.signal.throwIfAborted();
    if (context.mode === "simulate") {
      return yield* simulateZama(context, kind, amount, recipient, context.account);
    }
    return yield* track((emit) => runZama(context, kind, amount, recipient, context.account, emit));
  },
};
