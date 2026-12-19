import type { DocPage } from "../types";

export const ROUTES_METADATA_PAGE: DocPage = {
  slug: "routes-metadata",
  title: "Routes metadata",
  group: "SDK reference",
  description:
    "Read what every route hides, what it leaks and what it trusts, without requesting a quote.",
  intro: [
    "Route metadata describes the privacy model of each route. It is static, so you can render it in onboarding screens, comparison tables or tooltips before the user has entered a payment.",
  ],
  sections: [
    {
      id: "usage",
      title: "Usage",
      blocks: [
        {
          type: "paragraph",
          text: "Read it from a router instance with `router.routes`, or import `ROUTES` directly when you have no router yet.",
        },
        {
          type: "code",
          language: "ts",
          code: `import { ROUTES } from "@claire/router";

for (const route of ROUTES) {
  console.log(route.name, "hides", route.hides.join(", "));
}`,
        },
      ],
    },
    {
      id: "shape",
      title: "Shape",
      blocks: [
        {
          type: "code",
          language: "ts",
          code: `type Route = {
  id: "privacy-pools" | "hinkal" | "near" | "anomapay" | "zama";
  name: string;
  hides: ("sender" | "receiver" | "amount" | "balance")[];
  leaks: string[];
  trust: string[];
};`,
        },
        {
          type: "paragraph",
          text: "`hides` uses a fixed vocabulary of four properties, so you can compare routes programmatically. `leaks` and `trust` are short sentences meant for display.",
        },
      ],
    },
    {
      id: "values",
      title: "Values",
      blocks: [
        {
          type: "table",
          head: ["Id", "Name", "Hides", "Leaks", "Trust"],
          rows: [
            [
              "`privacy-pools`",
              "Privacy Pools",
              "sender, receiver, amount",
              "Deposit into the pool",
              "ASP approval",
            ],
            [
              "`anomapay`",
              "AnomaPay",
              "sender, receiver, amount",
              "Deposit into the pool",
              "Prover backend builds the proof",
            ],
            ["`zama`", "Zama", "amount, balance", "Sender and receiver addresses", "None"],
            [
              "`hinkal`",
              "Hinkal",
              "sender, receiver, amount",
              "Deposit into the pool",
              "Proving enclave",
            ],
            [
              "`near`",
              "NEAR Intents",
              "sender, receiver, amount",
              "Origin deposit and destination payout",
              "Permissioned private shard",
            ],
          ],
        },
      ],
    },
    {
      id: "networks",
      title: "NETWORKS",
      blocks: [
        {
          type: "paragraph",
          text: "`NETWORKS` holds the configuration behind each network: the chains, their public RPCs, the token addresses and decimals, and the contract deployments each route uses. Use it to format amounts and to show which chains a network supports.",
        },
        {
          type: "code",
          language: "ts",
          code: `import { NETWORKS } from "@claire/router";

const usdt = NETWORKS.mainnet.chains.bnb?.tokens.USDT;
console.log(usdt?.address, usdt?.decimals);`,
        },
      ],
    },
  ],
};
