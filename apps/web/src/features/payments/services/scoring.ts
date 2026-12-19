import type { FailedQuote, Quote, ReadyQuote, Route } from "../types";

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

export function scoreRoute(route: Route, terms: Terms) {
  const privacy = Math.max(0, route.hides.length / 4 - route.trust.length * 0.1);
  const speed = 1 - Math.min(terms.etaSeconds.max / MAX_ETA_SECONDS, 1);
  const cost = 1 - Math.min(terms.feeBps / MAX_FEE_BPS, 1);
  return privacy * PRIVACY_WEIGHT + speed * SPEED_WEIGHT + cost * COST_WEIGHT + FIT_WEIGHT;
}

export function rankQuotes(quotes: Quote[]): Quote[] {
  const ready = quotes
    .filter((quote): quote is ReadyQuote => quote.status === "ready")
    .sort((left, right) => right.score - left.score);
  const best = ready[0];
  const ranked = ready.map((quote) => ({
    ...quote,
    best: quote === best,
    deltaPercent:
      best && best.receive > 0 ? ((quote.receive - best.receive) / best.receive) * 100 : 0,
  }));
  const failed = quotes.filter((quote): quote is FailedQuote => quote.status === "failed");
  return [...ranked, ...failed];
}
