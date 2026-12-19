import {
  type Address,
  encodeFunctionData,
  erc20Abi,
  formatUnits,
  type Hex,
  isAddress,
  isHash,
} from "viem";

import { NATIVE_TOKEN, type NetworkConfig } from "../networks";
import type { RouterRuntime } from "../runtime";
import type { ExecutionStep } from "../types";
import {
  fetchStatus,
  ONE_CLICK_ASSETS,
  type OneClickStatus,
  type QuoteParams,
  requestQuote,
  submitDeposit,
} from "./one-click";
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
  type SimulatedCall,
  simulatedTxHash,
  simulateTransactions,
} from "./simulation";

const QUOTE_TTL_MS = 60_000;
const DEPOSIT_WINDOW_MS = 10 * 60_000;
const POLL_INTERVAL_MS = 3_000;
const POLL_LIMIT_MS = 30 * 60_000;

type OneClickToken = keyof typeof ONE_CLICK_ASSETS;

function isOneClickToken(token: string | undefined): token is OneClickToken {
  return token !== undefined && token in ONE_CLICK_ASSETS;
}

function resolveRoute(intent: PaymentIntent, account: Address | undefined) {
  const output = intent.kind === "swap" ? intent.outputToken : intent.token;
  const recipient = intent.recipient ?? (intent.kind === "swap" ? account : undefined);
  if (!isOneClickToken(intent.token) || !isOneClickToken(output)) {
    return { reason: "Only BNB, USDT and USDC" } as const;
  }
  if (!recipient || !isAddress(recipient)) {
    return { reason: "Enter a BNB Chain address" } as const;
  }
  return { input: intent.token, output, recipient };
}

function requireRoute(intent: PaymentIntent, account: Address) {
  const route = resolveRoute(intent, account);
  if (route.reason !== undefined) {
    throw new RouteUnavailableError(route.reason);
  }
  return route;
}

function chainFor(network: NetworkConfig) {
  const chain = network.nearIntents && network.chains[network.nearIntents.chainId];
  if (!chain) {
    throw new RouteUnavailableError("Mainnet only");
  }
  return chain;
}

function quoteParams(intent: PaymentIntent, account: Address, dry: boolean): QuoteParams {
  const route = requireRoute(intent, account);
  return {
    dry,
    originAsset: ONE_CLICK_ASSETS[route.input],
    destinationAsset: ONE_CLICK_ASSETS[route.output],
    amount: intent.amount.toString(),
    refundTo: account,
    recipient: route.recipient,
    deadline: new Date(Date.now() + DEPOSIT_WINDOW_MS).toISOString(),
  };
}

function failureMessage(result: OneClickStatus) {
  const reason = result.swapDetails?.refundReason;
  if (result.status === "REFUNDED") {
    return reason ? `Refunded to your wallet: ${reason}` : "Refunded to your wallet";
  }
  if (result.status === "INCOMPLETE_DEPOSIT") {
    return "Deposit was below the quoted amount";
  }
  return "NEAR Intents swap failed";
}

async function waitForSettlement(
  runtime: RouterRuntime,
  depositAddress: Address,
  depositTx: Hex,
  signal: AbortSignal,
) {
  const giveUpAt = Date.now() + POLL_LIMIT_MS;
  while (Date.now() < giveUpAt) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    signal.throwIfAborted();
    const result = await fetchStatus(runtime, depositAddress, signal).catch(() => null);
    if (result?.status === "SUCCESS") {
      const payout = result.swapDetails?.destinationChainTxHashes[0]?.hash;
      return payout && isHash(payout) ? payout : depositTx;
    }
    if (
      result?.status === "REFUNDED" ||
      result?.status === "FAILED" ||
      result?.status === "INCOMPLETE_DEPOSIT"
    ) {
      throw new Error(failureMessage(result));
    }
  }
  throw new Error("NEAR Intents is still settling, check the explorer later");
}

async function* simulateNearIntents(
  intent: PaymentIntent,
  quote: AdapterQuote,
  context: ExecutionContext,
): AsyncGenerator<ExecutionStep, ExecutionResult> {
  const { chain, tokens } = quote.chain;
  const token = tokens[intent.token];
  if (!token) {
    throw new RouteUnavailableError(`${intent.token} is not supported`);
  }
  if (intent.amount <= 0n) {
    throw new RouteUnavailableError("Enter an amount");
  }
  const route = requireRoute(intent, context.account);
  const checks = [`Recipient ${route.recipient} is a valid BNB Chain address`];
  yield { id: "sign", label: "Simulating: requesting dry NEAR Intents quote" };
  const dry = await requestQuote(
    context,
    quoteParams(intent, context.account, true),
    context.signal,
  );
  const amountOut = BigInt(dry.quote.amountOut);
  if (amountOut <= 0n) {
    throw new RouteUnavailableError("NEAR Intents quoted zero output");
  }
  const outDecimals = tokens[route.output]?.decimals ?? quote.receiveDecimals;
  checks.push(
    `Dry quote: ${formatUnits(intent.amount, token.decimals)} ${route.input} -> ${formatUnits(amountOut, outDecimals)} ${route.output} ($${dry.quote.amountInUsd.toFixed(2)} -> $${dry.quote.amountOutUsd.toFixed(2)}), ETA ${dry.quote.timeEstimate}s`,
    "Minimum output enforced server-side with 1% slippage, not returned by the quote schema",
    dry.confidential
      ? "Confidential settlement available"
      : "Confidential settlement unavailable, would settle publicly",
  );
  context.signal.throwIfAborted();
  yield { id: "approve", label: `Simulating: checking ${intent.token} balance` };
  checks.push(
    await requireBalance(context, chain, context.account, token, intent.amount, intent.token),
  );
  yield { id: "confirm", label: `Simulating: ${intent.token} deposit transfer` };
  const placeholder = context.account;
  const call: SimulatedCall =
    token.address === NATIVE_TOKEN
      ? {
          label: `${intent.token} send to placeholder deposit address (own account)`,
          to: placeholder,
          value: intent.amount,
        }
      : {
          label: `${intent.token} transfer to placeholder deposit address (own account)`,
          to: token.address,
          data: encodeFunctionData({
            abi: erc20Abi,
            functionName: "transfer",
            args: [placeholder, intent.amount],
          }),
        };
  checks.push(...(await simulateTransactions(context, chain, context.account, [call])));
  yield { id: "relay", label: "Simulating: settlement skipped" };
  checks.push("Real quote, deposit submit and settlement skipped in simulation");
  return { txHash: simulatedTxHash(`near${intent.kind}`), simulated: true, checks };
}

export const nearIntentsAdapter: RouteAdapter = {
  id: "near",
  unsupportedReason: (intent, { network }) => {
    if (!network.nearIntents) {
      return "Mainnet only";
    }
    if (intent.chainId !== network.nearIntents.chainId) {
      return "BNB Chain only";
    }
    if (intent.kind !== "swap" && intent.kind !== "send") {
      return "Swaps and sends only";
    }
    const route = resolveRoute(intent, intent.account);
    return route.reason ?? null;
  },
  async quote(intent, context) {
    const chain = chainFor(context.network);
    if (!intent.account) {
      throw new RouteUnavailableError("Connect a wallet");
    }
    const params = quoteParams(intent, intent.account, true);
    const result = await requestQuote(context, params, context.signal);
    const receiveToken = requireRoute(intent, intent.account).output;
    return {
      receive: BigInt(result.quote.amountOut),
      receiveToken,
      receiveDecimals: chain.tokens[receiveToken]?.decimals ?? 18,
      feeUsd: Math.max(0, result.quote.amountInUsd - result.quote.amountOutUsd),
      etaSeconds: { min: result.quote.timeEstimate, max: result.quote.timeEstimate * 3 },
      expiresAt: Date.now() + QUOTE_TTL_MS,
      chain,
      payload: { ...params, confidential: result.confidential },
    };
  },
  async *execute(intent, quote, context) {
    if (context.mode === "simulate") {
      return yield* simulateNearIntents(intent, quote, context);
    }
    const { chain, tokens } = quote.chain;
    const token = tokens[intent.token];
    if (!token) {
      throw new RouteUnavailableError(`${intent.token} is not supported`);
    }
    yield { id: "sign", label: "Locking NEAR Intents quote" };
    const live = await requestQuote(
      context,
      quoteParams(intent, context.account, false),
      context.signal,
    );
    const depositAddress = live.quote.depositAddress;
    if (!depositAddress || !isAddress(depositAddress)) {
      throw new RouteUnavailableError("NEAR Intents returned no deposit address");
    }
    context.signal.throwIfAborted();
    yield { id: "approve", label: `Confirm ${intent.token} deposit in wallet` };
    const wallet = context.walletClient(chain, context.account);
    if ((await wallet.getChainId()) !== chain.id) {
      await context.switchChain(chain);
    }
    const depositTx =
      token.address === NATIVE_TOKEN
        ? await wallet.sendTransaction({ to: depositAddress, value: intent.amount })
        : await wallet.writeContract({
            address: token.address,
            abi: erc20Abi,
            functionName: "transfer",
            args: [depositAddress, intent.amount],
          });
    yield { id: "confirm", label: "Confirming deposit on BNB Chain" };
    const receipt = await context
      .publicClient(chain)
      .waitForTransactionReceipt({ hash: depositTx });
    if (receipt.status !== "success") {
      throw new Error("Deposit transaction reverted");
    }
    await submitDeposit(context, depositTx, depositAddress, context.signal).catch(() => null);
    yield {
      id: "relay",
      label: live.confidential ? "Settling on NEAR private shard" : "Settling on NEAR Intents",
    };
    return {
      txHash: await waitForSettlement(context, depositAddress, depositTx, context.signal),
    };
  },
};
