import type { FailedQuote, Quote, QuoteRequest, ReadyQuote, Route, SwapRequest } from "../types";
import { findChain, findToken, ROUTES } from "./catalog";

const PRIVACY_WEIGHT = 0.5;
const SPEED_WEIGHT = 0.2;
const COST_WEIGHT = 0.2;
const FIT_WEIGHT = 0.1;
const MAX_ETA_SECONDS = 3600;
const MAX_FEE_BPS = 50;

type Terms = {
  feeBps: number;
  etaSeconds: { min: number; max: number };
};

function scoreRoute(route: Route, terms: Terms) {
  const privacy = Math.max(0, route.hides.length / 4 - route.trust.length * 0.1);
  const speed = 1 - Math.min(terms.etaSeconds.max / MAX_ETA_SECONDS, 1);
  const cost = 1 - Math.min(terms.feeBps / MAX_FEE_BPS, 1);
  return privacy * PRIVACY_WEIGHT + speed * SPEED_WEIGHT + cost * COST_WEIGHT + FIT_WEIGHT;
}

function rank(quotes: Quote[]): Quote[] {
  const ready = quotes
    .filter((quote): quote is ReadyQuote => quote.status === "ready")
    .sort((left, right) => right.score - left.score);
  const best = ready[0];
  const ranked = ready.map((quote) => ({
    ...quote,
    best: quote === best,
    deltaPercent: best ? ((quote.receive - best.receive) / best.receive) * 100 : 0,
  }));
  const failed = quotes.filter((quote): quote is FailedQuote => quote.status === "failed");
  return [...ranked, ...failed];
}

function readyQuote(route: Route, terms: Terms, receive: number, priceUsd: number, feeUsd: number) {
  return {
    status: "ready",
    route,
    etaSeconds: terms.etaSeconds,
    receive,
    receiveUsd: receive * priceUsd,
    feeUsd,
    score: scoreRoute(route, terms),
    deltaPercent: 0,
    best: false,
  } satisfies ReadyQuote;
}

export function getQuotes(request: QuoteRequest): Quote[] {
  const token = findToken(request.token);
  return rank(
    ROUTES.map((route): Quote => {
      if (!route.chains.includes(request.chainId)) {
        return {
          status: "failed",
          route,
          reason: `Not available on ${findChain(request.chainId).name}`,
        };
      }
      if (!route.tokens.includes(request.token)) {
        return { status: "failed", route, reason: `${request.token} is not supported` };
      }
      const receive = request.amount * (1 - route.feeBps / 10000);
      return readyQuote(
        route,
        route,
        receive,
        token.priceUsd,
        (request.amount - receive) * token.priceUsd,
      );
    }),
  );
}

export function getSwapQuotes(request: SwapRequest): Quote[] {
  const from = findToken(request.from);
  const to = findToken(request.to);
  return rank(
    ROUTES.map((route): Quote => {
      const swap = route.swap;
      if (!swap) {
        return { status: "failed", route, reason: "Private swaps are not supported" };
      }
      if (!swap.chains.includes(request.chainId)) {
        return {
          status: "failed",
          route,
          reason: `Not available on ${findChain(request.chainId).name}`,
        };
      }
      const inputUsd = request.amount * from.priceUsd;
      const feeUsd = inputUsd * (swap.feeBps / 10000);
      const receive = (inputUsd - feeUsd) / to.priceUsd;
      return readyQuote(route, swap, receive, to.priceUsd, feeUsd);
    }),
  );
}

export function createTxHash() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
