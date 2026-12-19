import { formatUnits } from "viem";

import { ADAPTERS } from "./adapters/registry";
import type { AdapterQuote, PaymentIntent, RouteAdapter } from "./adapters/route-adapter";
import { parsePrices, type Prices, pricesFromTokens } from "./prices";
import { findRoute, ROUTES } from "./routes";
import { createRuntime, type RouterRuntime } from "./runtime";
import { rankQuotes, scoreRoute } from "./scoring";
import type {
  ExecuteOptions,
  ExecutionStep,
  PrivacyReceipt,
  QuoteRequest,
  RouteQuote,
  Router,
  RouterOptions,
  SendOptions,
} from "./types";

const QUOTE_TIMEOUT_MS = 8000;
const PRICE_TTL_MS = 60_000;

type Executable = {
  adapter: RouteAdapter;
  intent: PaymentIntent;
  quote: AdapterQuote;
};

type QuoteOutcome = {
  quote: RouteQuote;
  executable?: Executable;
};

function errorReason(error: unknown) {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "Quote timed out";
  }
  return error instanceof Error && error.message ? error.message : "Quote unavailable";
}

async function fetchPrices(runtime: RouterRuntime): Promise<Prices> {
  const { prices, oneClick } = runtime.endpoints;
  const response = await runtime.fetch(prices ?? `${oneClick}/v0/tokens`);
  if (!response.ok) {
    throw new Error(`Prices returned ${response.status}`);
  }
  const body: unknown = await response.json();
  return prices ? parsePrices(body) : pricesFromTokens(body);
}

function inputDecimals(runtime: RouterRuntime, intent: PaymentIntent) {
  return runtime.network.chains[intent.chainId]?.tokens[intent.token]?.decimals ?? 18;
}

function toIntent(request: QuoteRequest): PaymentIntent {
  return {
    kind: request.kind,
    chainId: request.chain,
    token: request.token,
    outputToken: request.outputToken,
    amount: request.amount,
    recipient: request.recipient?.trim() || undefined,
    account: request.account,
  };
}

function unavailable(
  runtime: RouterRuntime,
  adapter: RouteAdapter,
  intent: PaymentIntent,
  reason: string,
): QuoteOutcome {
  const receiveToken = intent.outputToken ?? intent.token;
  return {
    quote: {
      id: crypto.randomUUID(),
      route: findRoute(adapter.id),
      status: "unavailable",
      reason,
      receive: 0n,
      receiveToken,
      receiveDecimals: runtime.network.chains[intent.chainId]?.tokens[receiveToken]?.decimals ?? 18,
      feeUsd: 0,
      etaSeconds: { min: 0, max: 0 },
      score: 0,
      best: false,
      expiresAt: 0,
    },
  };
}

async function quoteWith(
  runtime: RouterRuntime,
  adapter: RouteAdapter,
  intent: PaymentIntent,
  prices: Prices,
  signal: AbortSignal,
): Promise<QuoteOutcome> {
  const reason = adapter.unsupportedReason(intent, runtime);
  if (reason) {
    return unavailable(runtime, adapter, intent, reason);
  }
  const priceOf = (symbol: string) => prices[symbol] ?? 0;
  try {
    const quote = await adapter.quote(intent, {
      ...runtime,
      priceOf,
      signal: AbortSignal.any([
        signal,
        AbortSignal.timeout(adapter.quoteTimeoutMs ?? QUOTE_TIMEOUT_MS),
      ]),
    });
    const route = findRoute(adapter.id);
    const inputUsd =
      Number(formatUnits(intent.amount, inputDecimals(runtime, intent))) * priceOf(intent.token);
    const feeBps = inputUsd > 0 ? (quote.feeUsd / inputUsd) * 10000 : 0;
    return {
      quote: {
        id: crypto.randomUUID(),
        route,
        status: "ready",
        receive: quote.receive,
        receiveToken: quote.receiveToken,
        receiveDecimals: quote.receiveDecimals,
        feeUsd: quote.feeUsd,
        etaSeconds: quote.etaSeconds,
        score: scoreRoute(route, { feeBps, etaSeconds: quote.etaSeconds }),
        best: false,
        expiresAt: quote.expiresAt,
      },
      executable: { adapter, intent, quote },
    };
  } catch (error) {
    return unavailable(runtime, adapter, intent, errorReason(error));
  }
}

export function createRouter(options: RouterOptions): Router {
  const runtime = createRuntime(options);
  const executables = new WeakMap<RouteQuote, Executable>();
  let prices: { at: number; value: Promise<Prices> } | undefined;

  function loadPrices() {
    if (!prices || Date.now() - prices.at > PRICE_TTL_MS) {
      prices = {
        at: Date.now(),
        value: fetchPrices(runtime).catch(() => {
          prices = undefined;
          return {};
        }),
      };
    }
    return prices.value;
  }

  async function quote(request: QuoteRequest) {
    const intent = toIntent(request);
    const signal = request.signal ?? new AbortController().signal;
    const table = await loadPrices();
    const outcomes = await Promise.all(
      ADAPTERS.map((adapter) => quoteWith(runtime, adapter, intent, table, signal)),
    );
    const byId = new Map(outcomes.map((outcome) => [outcome.quote.id, outcome.executable]));
    const ranked = rankQuotes(outcomes.map((outcome) => outcome.quote));
    for (const ranking of ranked) {
      const executable = byId.get(ranking.id);
      if (executable) {
        executables.set(ranking, executable);
      }
    }
    return ranked;
  }

  async function* execute(
    routeQuote: RouteQuote,
    { account, signal }: ExecuteOptions,
  ): AsyncGenerator<ExecutionStep, PrivacyReceipt> {
    const executable = executables.get(routeQuote);
    if (!executable) {
      throw new Error(
        routeQuote.status === "ready"
          ? "Quote was not issued by this router"
          : (routeQuote.reason ?? "Route unavailable"),
      );
    }
    const { adapter, intent, quote: adapterQuote } = executable;
    const result = yield* adapter.execute(intent, adapterQuote, {
      ...runtime,
      account,
      mode: runtime.simulate ? "simulate" : "live",
      signal: signal ?? new AbortController().signal,
    });
    const { route } = routeQuote;
    return {
      route: route.id,
      kind: intent.kind,
      chain: intent.chainId,
      token: intent.token,
      amount: intent.amount,
      txHash: result.txHash,
      simulated: result.simulated ?? false,
      hides: [...route.hides],
      leaks: [...route.leaks],
      trust: [...route.trust],
      checks: result.checks ?? [],
      createdAt: new Date().toISOString(),
    };
  }

  async function send(routeQuote: RouteQuote, { onStep, ...rest }: SendOptions) {
    const steps = execute(routeQuote, rest);
    for (;;) {
      const next = await steps.next();
      if (next.done) {
        return next.value;
      }
      onStep?.(next.value);
    }
  }

  return { routes: ROUTES, quote, execute, send };
}
