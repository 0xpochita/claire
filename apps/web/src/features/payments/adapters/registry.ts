import { anomaPayAdapter } from "./anomapay";
import { hinkalAdapter } from "./hinkal";
import { nearIntentsAdapter } from "./near-intents";
import { privacyPoolsAdapter } from "./privacy-pools";
import type { RouteAdapter, RouteId } from "./route-adapter";
import { zamaAdapter } from "./zama";

export const ADAPTERS: RouteAdapter[] = [
  privacyPoolsAdapter,
  anomaPayAdapter,
  zamaAdapter,
  hinkalAdapter,
  nearIntentsAdapter,
];

export function findAdapter(id: RouteId) {
  return ADAPTERS.find((adapter) => adapter.id === id);
}
