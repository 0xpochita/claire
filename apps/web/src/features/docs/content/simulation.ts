import type { DocPage } from "../types";

export const SIMULATION_PAGE: DocPage = {
  slug: "simulation",
  title: "Simulation",
  group: "SDK reference",
  description: "Dry run any payment against live chain state before a single token moves.",
  intro: [
    "With `simulate: true`, `router.send` and `router.execute` run the same route logic as a live payment, but stop short of anything that moves funds. Each route checks what it can against live state and returns a receipt with `simulated: true` and a list of the checks that passed.",
  ],
  figure: {
    src: "/docs/simulation-confirm-full.jpg",
    alt: "The confirm dialog in simulation with the note that nothing is signed or sent",
    caption:
      "In simulation the confirm dialog runs every check against live chain state and never asks for a signature",
  },
  sections: [
    {
      id: "enable",
      title: "Enable simulation",
      blocks: [
        {
          type: "code",
          language: "ts",
          code: `const router = createRouter({
  network: "mainnet",
  provider: window.ethereum,
  simulate: true,
});

const receipt = await router.send(best, { account });

receipt.simulated;
receipt.checks;`,
        },
        {
          type: "paragraph",
          text: "Step labels in a simulation start with `Simulating:`, for example `Simulating: checking USDT balance`, so a progress view makes the mode obvious without extra work.",
        },
      ],
    },
    {
      id: "what-it-checks",
      title: "What it checks",
      blocks: [
        {
          type: "list",
          items: [
            "**Balances.** The input token balance of `account` covers the amount.",
            "**Transactions.** Approvals, deposits and transfers are executed with `eth_simulateV1` against the latest block, and the gas each one uses is recorded.",
            "**Live terms.** Relayer fees, swap routes and 1Click dry quotes are fetched exactly as in a live payment.",
            "**Recipients.** Addresses are validated for the route's format.",
            "**Proofs.** Privacy Pools generates a real deposit proof with a throwaway key.",
          ],
        },
        {
          type: "paragraph",
          text: "The RPC behind your `rpc` endpoint must support `eth_simulateV1`. The Claire RPC proxy allows it explicitly.",
        },
      ],
    },
    {
      id: "what-it-never-does",
      title: "What it never does",
      blocks: [
        {
          type: "callout",
          tone: "note",
          title: "Simulation is read only",
          text: "A simulation never sends a transaction, never asks the wallet for a signature that can move funds and never calls a relayer, solver or prover to submit anything.",
        },
        {
          type: "paragraph",
          text: "The `txHash` on a simulated receipt is a placeholder derived locally. It does not exist on chain, so never link it to a block explorer or present it as a payment.",
        },
      ],
    },
    {
      id: "coverage-by-route",
      title: "Coverage by route",
      blocks: [
        {
          type: "paragraph",
          text: "Some steps cannot run without a real signature or a protocol backend. Those are skipped and listed in `checks` as skipped, so the receipt is honest about what was verified.",
        },
        {
          type: "table",
          head: ["Route", "Checked", "Skipped"],
          rows: [
            [
              "Privacy Pools",
              "Balance, deposit proof, approve and deposit with `eth_simulateV1`, relayer fee, swap route, recipient",
              "Private account registration, spend proofs, relayed transactions",
            ],
            [
              "Hinkal",
              "Balance, approval to Hinkal, fresh swap price, recipient",
              "Deposit call, which needs Hinkal SDK calldata, proofs and relayer transfers",
            ],
            [
              "NEAR Intents",
              "Dry 1Click quote, balance, a transfer of the amount to your own account in place of the deposit address",
              "Real quote, deposit submission and settlement",
            ],
            [
              "AnomaPay",
              "Configuration, balance, Permit2 allowance and approval, fresh swap quote",
              "Permit2 signature, mint submission and backend proving",
            ],
            [
              "Zama",
              "USDC balance, approve and wrap into cUSDC, existence of a confidential balance",
              "Decryption permit, amount encryption, confidential transfer and unwrap",
            ],
          ],
        },
        {
          type: "callout",
          tone: "tip",
          text: "Zama balances are encrypted, so a simulation can only confirm that a cUSDC balance exists, not that it covers the amount.",
        },
      ],
    },
  ],
};
