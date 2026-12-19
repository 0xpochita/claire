import type { DocPage } from "../types";

export const SEND_AND_EXECUTE_PAGE: DocPage = {
  slug: "send-and-execute",
  title: "router.send and router.execute",
  group: "SDK reference",
  description:
    "Execute a ready quote, follow its progress step by step and receive a privacy receipt.",
  intro: [
    "Both methods execute a ready quote and produce a `PrivacyReceipt`. `router.send` is a promise with an optional progress callback. `router.execute` is an async generator that yields each step, for UIs that drive their own progress view.",
  ],
  sections: [
    {
      id: "send",
      title: "router.send",
      blocks: [
        {
          type: "code",
          language: "ts",
          code: `const receipt = await router.send(best, {
  account,
  onStep: (step) => setProgress(step.label),
});`,
        },
        {
          type: "table",
          head: ["Option", "Type", "Description"],
          rows: [
            [
              "`account`",
              "`0x${string}`",
              "The wallet that pays. It must be the account the provider signs with",
            ],
            [
              "`onStep`",
              "`(step: ExecutionStep) => void`, optional",
              "Called once for every step as it starts",
            ],
            [
              "`signal`",
              "`AbortSignal`, optional",
              "Stops waiting on the route, for example when the user leaves the page",
            ],
          ],
        },
        {
          type: "paragraph",
          text: "If any step fails, for example because the user rejects a signature or a relayer refuses the payment, the promise rejects with the route's error message and no receipt is produced. Sending an unavailable quote rejects with its `reason`.",
        },
        {
          type: "callout",
          tone: "note",
          text: "Pass the quote object exactly as `router.quote` returned it, to the same router. The router keeps the route's private execution data next to that object, so a copy made with spread, `structuredClone` or JSON is rejected with `Quote was not issued by this router`.",
        },
      ],
    },
    {
      id: "execute",
      title: "router.execute",
      blocks: [
        {
          type: "paragraph",
          text: "`router.execute` takes the same arguments without `onStep`: the quote and `{ account, signal }`. Iterate it with `for await` to render each step as it happens.",
        },
        {
          type: "code",
          language: "ts",
          code: `for await (const step of router.execute(best, { account })) {
  render(step);
}`,
        },
        {
          type: "paragraph",
          text: "The generator returns the receipt as its final value. `for await` discards a generator's return value, so step through it manually when you need the receipt as well:",
        },
        {
          type: "code",
          language: "ts",
          code: `const run = router.execute(best, { account });
let next = await run.next();
while (!next.done) {
  render(next.value);
  next = await run.next();
}
const receipt = next.value;`,
        },
      ],
    },
    {
      id: "steps",
      title: "Steps",
      blocks: [
        {
          type: "paragraph",
          text: "Each step has a stable `id` you can map to an icon and a `label` written for the user. Routes only emit the steps they need, and some emit the same id more than once.",
        },
        {
          type: "table",
          head: ["Id", "Meaning", "Example label"],
          rows: [
            [
              "`approve`",
              "A token approval or chain switch in the wallet",
              "Confirm USDT deposit in wallet",
            ],
            ["`sign`", "A wallet signature or a session unlock", "Sign in to Hinkal"],
            ["`prove`", "Local or remote proof generation", "Generating zero-knowledge proof"],
            [
              "`relay`",
              "A relayer or solver is submitting on the user's behalf",
              "Relaying private transfer inside the pool",
            ],
            [
              "`confirm`",
              "Waiting for the transaction to confirm on chain",
              "Confirming deposit on BNB Chain",
            ],
          ],
        },
      ],
    },
    {
      id: "privacy-receipt",
      title: "PrivacyReceipt",
      blocks: [
        {
          type: "code",
          language: "ts",
          code: `type PrivacyReceipt = {
  route: string;
  kind: "send" | "swap" | "shield" | "unshield" | "yield";
  chain: string;
  token: string;
  amount: bigint;
  txHash: \`0x\${string}\`;
  simulated: boolean;
  hides: string[];
  leaks: string[];
  trust: string[];
  checks: string[];
  createdAt: string;
};`,
        },
        {
          type: "table",
          head: ["Field", "Description"],
          rows: [
            ["`route`", "The id of the route that executed the payment"],
            ["`kind`", "The payment kind from the request"],
            ["`chain`", "The chain the payment started on"],
            ["`token`", "The input token"],
            ["`amount`", "The input amount in base units"],
            ["`txHash`", "The final transaction hash. A placeholder when `simulated` is `true`"],
            ["`simulated`", "`true` when the receipt comes from a dry run"],
            ["`hides`", "What the route kept private for this payment"],
            ["`leaks`", "What stayed public"],
            ["`trust`", "The parties or components the user had to trust"],
            ["`checks`", "Checks that passed during a simulation. Empty for live payments"],
            ["`createdAt`", "When the receipt was created, as an ISO 8601 string"],
          ],
        },
        {
          type: "paragraph",
          text: "Read [Privacy receipts](/docs/privacy-receipts) for guidance on presenting receipts to users.",
        },
      ],
    },
  ],
};
