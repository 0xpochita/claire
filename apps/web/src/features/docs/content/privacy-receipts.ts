import type { DocPage } from "../types";

export const PRIVACY_RECEIPTS_PAGE: DocPage = {
  slug: "privacy-receipts",
  title: "Privacy receipts",
  group: "Privacy",
  description:
    "Every payment ends with a receipt that states what the route hid, what stayed public and who had to be trusted.",
  intro: [
    "A transaction hash tells the user that something happened. A privacy receipt tells them what an observer can and cannot learn from it. Claire returns one for every payment, live or simulated, and it never claims more than the route that executed the payment provides.",
  ],
  figure: {
    src: "/docs/privacy-receipt-full.jpg",
    alt: "A simulated privacy receipt for a Privacy Pools swap listing what was hidden, what was public and the checks",
    caption:
      "Each receipt lists what stayed hidden, what stayed public, whom you trusted and the checks the route ran",
  },
  sections: [
    {
      id: "anatomy",
      title: "Anatomy of a receipt",
      blocks: [
        {
          type: "code",
          language: "ts",
          code: `{
  route: "zama",
  kind: "send",
  chain: "bnb",
  token: "USDC",
  amount: 25000000000000000000n,
  txHash: "0x9f3a…c21e",
  simulated: false,
  hides: ["amount", "balance"],
  leaks: ["Sender and receiver addresses"],
  trust: [],
  checks: [],
  createdAt: "2026-12-19T10:24:00.000Z"
}`,
        },
        {
          type: "table",
          head: ["Group", "Fields", "Answers"],
          rows: [
            [
              "Payment",
              "`route`, `kind`, `chain`, `token`, `amount`, `createdAt`",
              "What was paid, how and when",
            ],
            [
              "Proof",
              "`txHash`, `simulated`, `checks`",
              "Where to verify it, and whether it really happened",
            ],
            [
              "Privacy",
              "`hides`, `leaks`, `trust`",
              "What an observer can learn and whom the user relied on",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "The full field reference is on the [router.send](/docs/send-and-execute#privacy-receipt) page.",
        },
      ],
    },
    {
      id: "presenting-receipts",
      title: "Presenting receipts",
      blocks: [
        {
          type: "list",
          items: [
            "Show `hides` and `leaks` side by side, with the same weight. Users should see what stayed public as clearly as what stayed private.",
            "List `trust` in plain words. An empty list means the route relies on no named party beyond the chain itself.",
            "Mark simulated receipts unmistakably and never link their `txHash` to an explorer.",
            "Say when Nym carried the requests. Network privacy is separate from the route and is not part of `hides`.",
          ],
        },
      ],
    },
    {
      id: "storing-receipts",
      title: "Storing receipts",
      blocks: [
        {
          type: "paragraph",
          text: "A receipt links a wallet to a payment, which is exactly the link the route worked to hide. The Claire app keeps receipts in the browser, per account, and never sends them to a server.",
        },
        {
          type: "callout",
          tone: "warning",
          text: "Do not send receipts to analytics, logs or a backend database. If you need server side records, store only what the user explicitly chooses to keep.",
        },
      ],
    },
  ],
};
