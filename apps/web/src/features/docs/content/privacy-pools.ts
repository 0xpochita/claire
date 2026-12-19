import type { DocPage } from "../types";

export const PRIVACY_POOLS_PAGE: DocPage = {
  slug: "privacy-pools",
  title: "Privacy Pools",
  group: "Routes",
  description:
    "A compliant shielded pool by 0xbow on BNB Chain with private sends, private swaps through RelaySwaps and private yield on Aave.",
  intro: [
    "Privacy Pools v2 is a non-custodial shielded pool by 0xbow. Deposits become private notes that can be transferred inside the pool or withdrawn to any address with no on-chain link to the deposit. An Association Set Provider (ASP) screens every deposit, and only approved deposits can be spent privately. Claire uses the official `@0xbow/privacy-pools-v2-sdk`.",
  ],
  figure: {
    src: "/docs/private-yield-full.jpg",
    alt: "Private yield with live Aave rates and pool sizes for ppUSDT, ppUSDC and ppETH",
    caption: "Privacy Pools yield vaults with net APY and TVL read live from Aave and the pools",
  },
  sections: [
    {
      id: "at-a-glance",
      title: "At a glance",
      blocks: [
        {
          type: "table",
          head: ["Property", "Value"],
          rows: [
            ["Route id", "`privacy-pools`"],
            ["Kinds", "`shield`, `send`, `unshield`, `swap`, `yield`"],
            ["Chain", "BNB Chain"],
            [
              "Tokens",
              "BNB for the pool, USDT for yield, any configured BNB Chain token as swap output",
            ],
            ["Hides", "Sender, receiver, amount"],
            ["Public", "Deposit into the pool"],
            ["Trust", "ASP approval"],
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
          text: "The first time an account uses the pool, it registers a private account, which takes two transactions. The deposit itself is a single transaction to the pool Entrypoint. The new note stays pending until the ASP approves it, which typically takes 10 to 60 minutes.",
        },
        { type: "heading", text: "Send and unshield" },
        {
          type: "paragraph",
          text: "The route selects approved notes that cover the amount plus the relayer fee, generates a zero-knowledge proof in the browser and hands it to a relayer, who pays the gas. If the recipient has a registered private account, the payment is a private transfer inside the pool. Otherwise it becomes a private withdrawal to the recipient's address.",
        },
        { type: "heading", text: "Private swap" },
        {
          type: "paragraph",
          text: "Swaps spend a shielded note and swap in one relayed proof through the RelaySwaps contract, with the swap route sourced from LiFi. The output goes to the recipient, or to `account` when no recipient is set. Slippage is fixed at 0.5% and a quote without a minimum output is rejected.",
        },
        { type: "heading", text: "Private yield" },
        {
          type: "paragraph",
          text: "A `yield` payment deposits USDT into the ppUSDT vault, which supplies Aave v3. The vault keeps 20% of the yield, so the net APY is 80% of the Aave rate. The deposit is private in the same way as a shield.",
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
            [
              "`shield`, `yield`",
              "None beyond gas",
              "10 to 60 minutes until the ASP approves the note",
            ],
            ["`send`, `unshield`", "Relayer fee, paid in the moved asset", "30 to 120 seconds"],
            ["`swap`", "LiFi fees and gas, paid from the note", "30 to 120 seconds"],
          ],
        },
        {
          type: "paragraph",
          text: "The minimum deposit is 0.02 BNB for the pool and 10 USDT for the yield vault.",
        },
      ],
    },
    {
      id: "steps",
      title: "Steps",
      blocks: [
        {
          type: "list",
          items: [
            "`sign`: Register your private account (2 transactions), first use only",
            "`prove`: Preparing private deposit, or Generating zero-knowledge proof",
            "`approve`: Approve the vault to use your tokens, yield only",
            "`relay`: Relaying private transfer inside the pool, or Proving and relaying private swap",
            "`confirm`: Confirm the deposit in your wallet",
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
            "Note discovery reads pool history with `eth_getLogs`, which the public BNB Chain RPC does not serve. Set `RPC_URL_56` to an archive RPC behind your proxy.",
            "A spend can combine at most five notes from at most two deposits. Larger balances spread over many deposits may answer `Not enough approved private balance`.",
            "Circuit artifacts load from IPFS. Public gateways often block browser requests, so serve them through the `/api/ipfs` proxy.",
            "The SDK talks to its relayer, the ASP and IPFS with its own connections, so those calls do not pass through your `fetch`.",
            "The deposit and any withdrawal to a public address are visible on chain. Withdraw to a fresh address and avoid unusual exact amounts.",
          ],
        },
      ],
    },
    {
      id: "example",
      title: "Example",
      blocks: [
        {
          type: "code",
          language: "ts",
          title: "private-swap.ts",
          code: `const quotes = await router.quote({
  kind: "swap",
  chain: "bnb",
  token: "BNB",
  outputToken: "USDT",
  amount: 50000000000000000n,
  account,
});

const pool = quotes.find((quote) => quote.route.id === "privacy-pools");
if (pool?.status === "ready") {
  await router.send(pool, { account });
}`,
        },
      ],
    },
  ],
};
