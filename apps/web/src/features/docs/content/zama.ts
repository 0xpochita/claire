import type { DocPage } from "../types";

export const ZAMA_PAGE: DocPage = {
  slug: "zama",
  title: "Zama",
  group: "Routes",
  description:
    "A confidential token, cUSDC, that encrypts balances and transfer amounts with fully homomorphic encryption.",
  intro: [
    "Zama's confidential token standard wraps an ordinary ERC-20 into a token whose balances and transfer amounts are encrypted on chain with fully homomorphic encryption. Unlike a shielded pool, the sender and receiver addresses stay visible, but nobody can read how much moved or how much anyone holds. Claire uses `@zama-fhe/sdk`.",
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
            ["Route id", "`zama`"],
            ["Kinds", "`shield`, `send`, `unshield`"],
            ["Chain", "BNB Chain"],
            ["Tokens", "USDC, wrapped as cUSDC"],
            ["Hides", "Amount, balance"],
            ["Public", "Sender and receiver addresses"],
            ["Trust", "None listed. Decryption relies on Zama's threshold key management service"],
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      title: "How it works",
      blocks: [
        { type: "heading", text: "Shield" },
        {
          type: "paragraph",
          text: "The wallet approves USDC and wraps it into cUSDC. From then on the balance is an encrypted handle on chain.",
        },
        { type: "heading", text: "Send" },
        {
          type: "paragraph",
          text: "The user authorizes decryption of their balance, the amount is encrypted in the browser and the wallet signs a confidential transfer to the recipient's `0x` address.",
        },
        { type: "heading", text: "Unshield" },
        {
          type: "paragraph",
          text: "The router requests an unwrap, waits for the encrypted amount to be decrypted and finalizes the withdrawal back to plain USDC.",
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
            ["`shield`", "None beyond gas", "15 to 40 seconds"],
            ["`send`", "None beyond gas", "15 to 40 seconds"],
            ["`unshield`", "None beyond gas", "30 to 90 seconds"],
          ],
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
            "The cUSDC deployment the route uses today is on the BNB Chain testnet, chain id 97, and the wallet is switched there before execution.",
            "cUSDC has 6 decimals. Amounts are converted from the input token's decimals, and an amount that rounds to zero is rejected.",
            "Zama does not swap and has no yield. Those requests answer `Swaps are not supported` and `Yield is not supported`.",
            "Because balances are encrypted, a simulation can only confirm that a cUSDC balance exists.",
          ],
        },
      ],
    },
  ],
};
