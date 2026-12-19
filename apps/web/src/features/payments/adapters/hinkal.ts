import type { EvmSwapPrice, Hinkal } from "@hinkal/common";
import type { Eip1193Provider } from "ethers";
import {
  type Address,
  encodeFunctionData,
  erc20Abi,
  formatUnits,
  type Hex,
  isAddress,
  isHex,
  zeroAddress,
} from "viem";

import {
  type ChainConfig,
  NATIVE_TOKEN,
  type NetworkConfig,
  type TokenConfig,
} from "@/config/networks";
import { getPublicClient, switchChain } from "@/features/wallet";

import { priceOf } from "../services/price-store";
import type { PaymentKind, TokenSymbol } from "../types";
import {
  type AdapterContext,
  type AdapterQuote,
  type ExecutionContext,
  type ExecutionResult,
  type ExecutionStep,
  type PaymentIntent,
  type RouteAdapter,
  RouteUnavailableError,
} from "./route-adapter";
import { requireBalance, simulatedTxHash, simulateTransactions } from "./simulation";

type HinkalInstance = Hinkal<unknown>;

const HINKAL_CONTRACT: Address = "0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4";
const SHIELDED_BALANCE_SKIPPED =
  "Shielded balance check skipped in simulation: needs Hinkal key signature";
const BPS = 10_000n;
const PRIVATE_FEE_BPS = 25n;
const SWAP_FEE_BPS = 35n;
const QUOTE_TTL_MS = 60_000;
const POLL_INTERVAL_MS = 5_000;
const MAX_POLLS = 180;
const SEND_ETA = { min: 30, max: 90 };
const SWAP_ETA = { min: 60, max: 180 };
const SUPPORTED_KINDS = new Set<PaymentKind>(["shield", "send", "unshield", "swap"]);
const SUPPORTED_TOKENS = new Set<TokenSymbol>(["USDT", "USDC", "BNB"]);
const COMPLETED_STATUSES = new Set<string>(["completed"]);
const FAILED_STATUSES = new Set<string>(["failed", "deposit_failed"]);

const sessions = new Map<Address, Promise<HinkalInstance>>();
let pricer: Promise<HinkalInstance> | undefined;

function unsupportedReason(intent: PaymentIntent, network: NetworkConfig) {
  if (!network.hinkal) {
    return "Mainnet only";
  }
  if (intent.chainId !== network.hinkal.chainId) {
    return "BNB Chain only";
  }
  if (!SUPPORTED_KINDS.has(intent.kind)) {
    return "Not supported on Hinkal";
  }
  const chain = network.chains[intent.chainId];
  const symbols = intent.kind === "swap" ? [intent.token, intent.outputToken] : [intent.token];
  if (
    symbols.some((symbol) => !symbol || !SUPPORTED_TOKENS.has(symbol) || !chain?.tokens[symbol])
  ) {
    return "Token not supported on Hinkal";
  }
  if (intent.kind === "swap" && intent.outputToken === intent.token) {
    return "Pick a different output token";
  }
  return null;
}

function requireChain(intent: PaymentIntent, network: NetworkConfig) {
  const reason = unsupportedReason(intent, network);
  const chain = network.chains[intent.chainId];
  if (reason || !chain) {
    throw new RouteUnavailableError(reason ?? "Chain not configured");
  }
  return chain;
}

function requireToken(chain: ChainConfig, symbol: TokenSymbol | undefined) {
  const config = symbol ? chain.tokens[symbol] : undefined;
  if (!symbol || !config) {
    throw new RouteUnavailableError("Token not supported on Hinkal");
  }
  return { symbol, ...config };
}

function hinkalAddress(token: TokenConfig) {
  return token.address.toLowerCase() === NATIVE_TOKEN ? zeroAddress : token.address;
}

function feeUsd(symbol: TokenSymbol, amount: bigint, decimals: number, bps: bigint) {
  return Number(formatUnits((amount * bps) / BPS, decimals)) * priceOf(symbol);
}

function getPricer() {
  pricer ??= import("@hinkal/common").then((sdk) => new sdk.Hinkal({ disableCaching: true }));
  return pricer;
}

async function fetchSwapPrice(
  hinkal: HinkalInstance,
  chain: ChainConfig,
  input: TokenConfig,
  output: TokenConfig,
  amount: bigint,
): Promise<EvmSwapPrice> {
  const price = await hinkal.getEvmSwapPrices(
    chain.chain.id,
    formatUnits(amount, input.decimals),
    hinkalAddress(input),
    hinkalAddress(output),
  );
  if (!price) {
    throw new RouteUnavailableError("No Hinkal swap price");
  }
  return price;
}

async function quote(
  intent: PaymentIntent,
  { network, signal }: AdapterContext,
): Promise<AdapterQuote> {
  const chain = requireChain(intent, network);
  const input = requireToken(chain, intent.token);
  const expiresAt = Date.now() + QUOTE_TTL_MS;
  if (intent.kind !== "swap") {
    return {
      receive: intent.amount,
      receiveToken: input.symbol,
      receiveDecimals: input.decimals,
      feeUsd:
        intent.kind === "shield"
          ? 0
          : feeUsd(input.symbol, intent.amount, input.decimals, PRIVATE_FEE_BPS),
      etaSeconds: SEND_ETA,
      expiresAt,
      chain,
    };
  }
  const output = requireToken(chain, intent.outputToken);
  const price = await fetchSwapPrice(await getPricer(), chain, input, output, intent.amount);
  signal.throwIfAborted();
  return {
    receive: (price.outSwapAmountValue * (BPS - SWAP_FEE_BPS)) / BPS,
    receiveToken: output.symbol,
    receiveDecimals: output.decimals,
    feeUsd: feeUsd(input.symbol, intent.amount, input.decimals, SWAP_FEE_BPS),
    etaSeconds: SWAP_ETA,
    expiresAt,
    chain,
  };
}

async function openSession(account: Address) {
  const ethereum = (window as { ethereum?: Eip1193Provider }).ethereum;
  if (!ethereum) {
    throw new Error("No browser wallet found");
  }
  const [{ BrowserProvider }, { prepareEthersHinkal }] = await Promise.all([
    import("ethers"),
    import("@hinkal/common/providers/prepareEthersHinkal"),
  ]);
  const signer = await new BrowserProvider(ethereum).getSigner(account);
  return prepareEthersHinkal(signer);
}

function getSession(account: Address) {
  const cached = sessions.get(account);
  if (cached) {
    return cached;
  }
  const session = openSession(account);
  sessions.set(account, session);
  session.catch(() => sessions.delete(account));
  return session;
}

function toTxHash(result: unknown): Hex {
  const hash =
    typeof result === "object" && result !== null && "hash" in result ? result.hash : result;
  if (typeof hash !== "string" || !isHex(hash) || hash.length !== 66) {
    throw new Error("Hinkal returned no transaction hash");
  }
  return hash;
}

async function confirm(chain: ChainConfig, result: unknown) {
  const hash = toTxHash(result);
  const receipt = await getPublicClient(chain.chain).waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error("Hinkal transaction reverted");
  }
  return { txHash: hash };
}

async function waitForSchedule(hinkal: HinkalInstance, scheduleId: string, signal: AbortSignal) {
  for (let attempt = 0; attempt < MAX_POLLS; attempt += 1) {
    const { transactions } = await hinkal.checkSendTransactionStatus(scheduleId);
    if (transactions.some((tx) => FAILED_STATUSES.has(tx.status))) {
      throw new Error("Hinkal private send failed");
    }
    if (transactions.length > 0 && transactions.every((tx) => COMPLETED_STATUSES.has(tx.status))) {
      return transactions[0]?.txHash ?? undefined;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    signal.throwIfAborted();
  }
  throw new Error("Hinkal private send timed out");
}

function requireAddress(value: string) {
  if (!isAddress(value)) {
    throw new Error("Enter a valid 0x recipient address");
  }
  return value;
}

async function* simulateHinkal(
  intent: PaymentIntent,
  { network, signal, account }: ExecutionContext,
): AsyncGenerator<ExecutionStep, ExecutionResult> {
  const chain = requireChain(intent, network);
  const input = requireToken(chain, intent.token);
  const recipient = intent.recipient;
  const checks: string[] = [];
  const done = () => ({
    txHash: simulatedTxHash(`hinkal${intent.kind}`),
    simulated: true,
    checks,
  });

  if (intent.amount <= 0n) {
    throw new Error("Enter an amount");
  }

  if (intent.kind === "shield" || (intent.kind === "send" && recipient && isAddress(recipient))) {
    yield { id: "approve", label: "Simulating: balance and approval" };
    checks.push(await requireBalance(chain.chain, account, input, intent.amount, input.symbol));
    signal.throwIfAborted();
    if (hinkalAddress(input) === zeroAddress) {
      checks.push("Native deposit call skipped in simulation: needs Hinkal SDK calldata");
    } else {
      checks.push(
        ...(await simulateTransactions(chain.chain, account, [
          {
            label: `Approve ${input.symbol} to Hinkal`,
            to: input.address,
            data: encodeFunctionData({
              abi: erc20Abi,
              functionName: "approve",
              args: [HINKAL_CONTRACT, intent.amount],
            }),
          },
        ])),
      );
      checks.push("Hinkal deposit call skipped in simulation: needs Hinkal SDK calldata");
    }
    if (intent.kind === "send") {
      checks.push("Relayer withdraw to recipient skipped in simulation");
    }
    return done();
  }

  if (intent.kind === "send") {
    if (!recipient) {
      throw new Error("Enter a recipient");
    }
    yield { id: "prove", label: "Simulating: private transfer" };
    checks.push(`Private recipient ${recipient} provided`, SHIELDED_BALANCE_SKIPPED);
    checks.push("Proof generation and relayer transfer skipped in simulation");
    return done();
  }

  if (intent.kind === "unshield") {
    const to = recipient ? requireAddress(recipient) : account;
    yield { id: "prove", label: "Simulating: unshield" };
    checks.push(`Withdraw recipient ${to} is a valid address`, SHIELDED_BALANCE_SKIPPED);
    checks.push("Proof generation and withdraw transaction skipped in simulation");
    return done();
  }

  const output = requireToken(chain, intent.outputToken);
  yield { id: "prove", label: "Simulating: fresh swap price" };
  const price = await fetchSwapPrice(await getPricer(), chain, input, output, intent.amount);
  signal.throwIfAborted();
  checks.push(
    `Swap ${formatUnits(intent.amount, input.decimals)} ${input.symbol} returns ${formatUnits(price.outSwapAmountValue, output.decimals)} ${output.symbol} before fees`,
    SHIELDED_BALANCE_SKIPPED,
    "Proof generation and private swap transaction skipped in simulation",
  );
  return done();
}

export const hinkalAdapter: RouteAdapter = {
  id: "hinkal",
  quoteTimeoutMs: 20_000,
  unsupportedReason,
  quote,
  async *execute(intent, _quote, context) {
    if (context.mode === "simulate") {
      return yield* simulateHinkal(intent, context);
    }
    const { network, signal, account } = context;
    const chain = requireChain(intent, network);
    const chainId = chain.chain.id;
    const token = hinkalAddress(requireToken(chain, intent.token));
    const recipient = intent.recipient;
    await switchChain(chain.chain);
    yield { id: "sign", label: "Sign in to Hinkal" };
    const hinkal = await getSession(account);
    signal.throwIfAborted();

    if (intent.kind === "shield") {
      yield { id: "approve", label: "Approve and shield" };
      const response = await hinkal.deposit(chainId, [token], [intent.amount]);
      yield { id: "confirm", label: "Confirming" };
      return confirm(chain, response);
    }

    if (intent.kind === "send" && recipient && isAddress(recipient)) {
      yield { id: "approve", label: "Approve and deposit" };
      const { depositTxHash, scheduleId } = await hinkal.depositAndWithdraw(
        chainId,
        token,
        [intent.amount],
        [recipient],
      );
      yield { id: "relay", label: "Relaying private send" };
      const payout = await waitForSchedule(hinkal, scheduleId, signal);
      return { txHash: toTxHash(payout ?? depositTxHash) };
    }

    if (intent.kind === "send") {
      if (!recipient) {
        throw new Error("Enter a recipient");
      }
      yield { id: "prove", label: "Generating proof" };
      const response = await hinkal.transfer(chainId, [token], [-intent.amount], recipient);
      yield { id: "confirm", label: "Confirming" };
      return confirm(chain, response);
    }

    if (intent.kind === "unshield") {
      const to = recipient ? requireAddress(recipient) : account;
      yield { id: "prove", label: "Generating proof" };
      const response = await hinkal.withdraw(chainId, [token], [-intent.amount], to, false);
      yield { id: "confirm", label: "Confirming" };
      return confirm(chain, response);
    }

    const input = requireToken(chain, intent.token);
    const output = requireToken(chain, intent.outputToken);
    const price = await fetchSwapPrice(hinkal, chain, input, output, intent.amount);
    const { ExternalActionId } = await import("@hinkal/common");
    yield { id: "prove", label: "Generating proof" };
    const response = await hinkal.swap(
      chainId,
      [token, hinkalAddress(output)],
      [-intent.amount, price.outSwapAmountValue],
      ExternalActionId.Lifi,
      price.lifiDataValue,
    );
    yield { id: "confirm", label: "Confirming" };
    return confirm(chain, response);
  },
};
