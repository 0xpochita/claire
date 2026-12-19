import type { DocPage } from "../types";

export const ANOMAPAY_PAGE: DocPage = {
  slug: "anomapay",
  title: "AnomaPay",
  group: "Routes",
  description:
    "Private USDC and USDT payments on the Anoma resource machine, proved by the AnomaPay backend.",
  intro: [
    "AnomaPay brings Anoma's resource model to EVM chains. Tokens are deposited with a Permit2 signature, held as private resources and moved with proofs built by the AnomaPay backend operated by Heliax. Claire uses `@anomaorg/anoma-app-sdk`.",
  ],
  sections: [
    {
      id: "at-a-glance",
      title: "At a glance",
      blocks: [
        {
          type: "table",
          head: ["Property", "Value"],
          rows: [
            ["Route id", "`anomapay`"],
            ["Kinds", "`shield`, `send`, `unshield`, `swap`"],
            ["Chain", "BNB Chain"],
            ["Tokens", "USDC, USDT. Swaps go between the two"],
            ["Hides", "Sender, receiver, amount"],
            ["Public", "Deposit into the pool"],
            ["Trust", "Prover backend builds the proof"],
          ],
        },
      ],
    },
    {
      id: "credentials",
      title: "Backend credentials",
      blocks: [
        {
          type: "paragraph",
          text: "AnomaPay needs access to its backend, its indexer and its Envio endpoint, which Heliax issues to integrators. Pass them as the `anomaPay` option:",
        },
        {
          type: "code",
          language: "ts",
          code: `createRouter({
  network: "mainnet",
  provider: window.ethereum,
  anomaPay: {
    backendUrl: process.env.NEXT_PUBLIC_ANOMA_BACKEND_URL,
    indexerUrl: process.env.NEXT_PUBLIC_ANOMA_INDEXER_URL,
    envioUrl: process.env.NEXT_PUBLIC_ANOMA_ENVIO_URL,
  },
});`,
        },
        {
          type: "paragraph",
          text: "Without `backendUrl` the route answers `Backend access pending` for every request. Shielding works with the backend alone, while sends, unshields and swaps also need `indexerUrl` and otherwise answer `Indexer access pending`.",
        },
      ],
    },
    {
      id: "how-it-works",
      title: "How it works",
      blocks: [
        {
          type: "list",
          items: [
            "Every payment starts by unlocking the user's AnomaPay keys with a wallet signature.",
            "**Shield** switches the wallet to the target chain, checks the Permit2 allowance, approves it if needed and signs a Permit2 deposit.",
            "**Send** to an AnomaPay Pay Address transfers privately. Send to a `0x` address withdraws privately to that address.",
            "**Unshield** withdraws to the recipient, or to `account` when no recipient is set.",
            "**Swap** exchanges USDC for USDT or the reverse from the private balance.",
          ],
        },
        {
          type: "paragraph",
          text: "The backend then builds the proof and submits the transaction. The router polls it every five seconds for up to ten minutes.",
        },
      ],
    },
    {
      id: "fees-and-timing",
      title: "Fees and timing",
      blocks: [
        {
          type: "table",
          head: ["Kind", "Fee", "ETA"],
          rows: [
            ["`shield`", "None beyond gas", "60 to 180 seconds"],
            ["`send`, `unshield`, `swap`", "About 0.2% of the amount", "60 to 180 seconds"],
          ],
        },
        {
          type: "paragraph",
          text: "The router refuses to execute when the backend fee exceeds 10% of the amount, with the error `AnomaPay fee is too high for this amount`.",
        },
      ],
    },
    {
      id: "caveats",
      title: "Caveats",
      blocks: [
        {
          type: "list",
          items: [
            "The proof is built by the AnomaPay backend rather than in the browser, so the backend sees the payment details. That is listed as a trust assumption.",
            "Recipients that are neither a `0x` address nor a valid Pay Address answer `Recipient is not an AnomaPay Pay Address`.",
          ],
        },
      ],
    },
  ],
};
