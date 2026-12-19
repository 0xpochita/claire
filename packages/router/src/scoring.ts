import type { RouteInfo, RouteQuote } from "./types";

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

export function scoreRoute(route: RouteInfo, terms: Terms) {
  const privacy = Math.max(0, route.hides.length / 4 - route.trust.length * 0.1);
  const speed = 1 - Math.min(terms.etaSeconds.max / MAX_ETA_SECONDS, 1);
  const cost = 1 - Math.min(terms.feeBps / MAX_FEE_BPS, 1);
  return privacy * PRIVACY_WEIGHT + speed * SPEED_WEIGHT + cost * COST_WEIGHT + FIT_WEIGHT;
}

export function rankQuotes(quotes: RouteQuote[]): RouteQuote[] {
  const ready = quotes
    .filter((quote) => quote.status === "ready")
    .sort((left, right) => right.score - left.score);
  const unavailable = quotes.filter((quote) => quote.status !== "ready");
  return [...ready.map((quote, index) => ({ ...quote, best: index === 0 })), ...unavailable];
}
