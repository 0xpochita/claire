import type { RouteId, RouteInfo } from "./types";

export const ROUTES: RouteInfo[] = [
  {
    id: "privacy-pools",
    name: "Privacy Pools",
    hides: ["sender", "receiver", "amount"],
    leaks: ["Deposit into the pool"],
    trust: ["ASP approval"],
  },
  {
    id: "anomapay",
    name: "AnomaPay",
    hides: ["sender", "receiver", "amount"],
    leaks: ["Deposit into the pool"],
    trust: ["Prover backend builds the proof"],
  },
  {
    id: "zama",
    name: "Zama",
    hides: ["amount", "balance"],
    leaks: ["Sender and receiver addresses"],
    trust: [],
  },
  {
    id: "hinkal",
    name: "Hinkal",
    hides: ["sender", "receiver", "amount"],
    leaks: ["Deposit into the pool"],
    trust: ["Proving enclave"],
  },
  {
    id: "near",
    name: "NEAR Intents",
    hides: ["sender", "receiver", "amount"],
    leaks: ["Origin deposit and destination payout"],
    trust: ["Permissioned private shard"],
  },
];

export function findRoute(id: RouteId) {
  return ROUTES.find((route) => route.id === id) ?? ROUTES[0]!;
}
