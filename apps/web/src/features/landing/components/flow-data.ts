import type { BrandName } from "@/components/brand-logo";

export type PanelRow = {
  label: string;
  value: string;
  logo?: BrandName;
  tone?: "hidden" | "public";
};

export type PanelRoute = {
  logo: BrandName;
  label: string;
  meta: string;
  best?: boolean;
};

export type Panel =
  | { kind: "rows"; heading: string; rows: PanelRow[]; action?: string }
  | { kind: "routes"; heading: string; routes: PanelRoute[] }
  | { kind: "code"; heading: string; lines: string[] };

export type FlowStep = {
  title: string;
  text: string;
  panel: Panel;
};

export type Flow = {
  id: string;
  label: string;
  steps: FlowStep[];
};

export const FLOWS: Flow[] = [
  {
    id: "send",
    label: "Send privately",
    steps: [
      {
        title: "Connect one wallet",
        text: "View public and shielded balances across every chain in one place",
        panel: {
          kind: "rows",
          heading: "Balances",
          rows: [
            { label: "Ethereum", value: "1240 USDC", logo: "Ethereum" },
            { label: "BNB Chain", value: "860 USDT", logo: "BNB Chain" },
            { label: "Base", value: "300 USDC", logo: "Base" },
            { label: "Shielded", value: "420 USDC", tone: "hidden" },
          ],
        },
      },
      {
        title: "Choose a recipient",
        text: "Send to any address or create a claim link",
        panel: {
          kind: "rows",
          heading: "New payment",
          rows: [
            { label: "Amount", value: "25 USDC" },
            { label: "To", value: "0x2d4b…0e58" },
            { label: "Chain", value: "Best route" },
          ],
          action: "Get quotes",
        },
      },
      {
        title: "Compare routes",
        text: "Each route returns its fee and wait time and what remains public",
        panel: {
          kind: "routes",
          heading: "Quotes",
          routes: [
            { logo: "Privacy Pools", label: "Privacy Pools", meta: "Hides sender and receiver" },
            { logo: "AnomaPay", label: "AnomaPay", meta: "Hides sender · receiver · amount" },
            { logo: "Zama", label: "Zama", meta: "Hides amount and balance", best: true },
          ],
        },
      },
      {
        title: "Receive a receipt",
        text: "Claire executes the selected route and records what remained visible",
        panel: {
          kind: "rows",
          heading: "Privacy receipt",
          rows: [
            { label: "Route", value: "Zama", logo: "Zama" },
            { label: "Hidden", value: "Amount and balance", tone: "hidden" },
            { label: "Public", value: "Sender and receiver", tone: "public" },
            { label: "Network", value: "Nym mixnet", logo: "Nym" },
            { label: "Tx hash", value: "0x9f3a…c21e" },
          ],
        },
      },
    ],
  },
  {
    id: "claim",
    label: "Claim links",
    steps: [
      {
        title: "Create a link",
        text: "Funds are shielded into a one time key stored inside the link",
        panel: {
          kind: "rows",
          heading: "New claim link",
          rows: [
            { label: "Amount", value: "50 USDC" },
            { label: "Route", value: "Privacy Pools", logo: "Privacy Pools" },
            { label: "Key", value: "One time" },
          ],
          action: "Create link",
        },
      },
      {
        title: "Share the link",
        text: "The key stays in the URL fragment and never reaches a server",
        panel: {
          kind: "rows",
          heading: "Claim link",
          rows: [
            { label: "Link", value: "claire.app/c#k2…9x" },
            { label: "Key location", value: "URL fragment" },
            { label: "Server sees", value: "Nothing", tone: "hidden" },
          ],
        },
      },
      {
        title: "Open the link",
        text: "A new shielded account is created for the recipient without a wallet",
        panel: {
          kind: "rows",
          heading: "Claim 50 USDC",
          rows: [
            { label: "From", value: "Shielded sender", tone: "hidden" },
            { label: "To", value: "New shielded account" },
          ],
          action: "Claim funds",
        },
      },
      {
        title: "Claim privately",
        text: "Funds move into the shielded account of the recipient with a receipt for both parties",
        panel: {
          kind: "rows",
          heading: "Claim receipt",
          rows: [
            { label: "Status", value: "Claimed", tone: "hidden" },
            { label: "Route", value: "Privacy Pools", logo: "Privacy Pools" },
            { label: "Public", value: "Pool deposit", tone: "public" },
            { label: "Network", value: "Nym mixnet", logo: "Nym" },
          ],
        },
      },
    ],
  },
  {
    id: "sdk",
    label: "API & SDK",
    steps: [
      {
        title: "Install the router",
        text: "A single package provides every private route through one interface",
        panel: { kind: "code", heading: "Terminal", lines: ["pnpm add @claire/router"] },
      },
      {
        title: "Request quotes",
        text: "Every route returns a typed quote in the same format",
        panel: {
          kind: "code",
          heading: "quote.ts",
          lines: [
            "const quotes = await router.quote({",
            '  kind: "send",',
            '  chain: "bnb",',
            '  token: "USDT",',
            "  amount: 25_000000000000000000n,",
            '  recipient: "0x2d4b…0e58",',
            "  account,",
            "});",
          ],
        },
      },
      {
        title: "Execute the payment",
        text: "Execute the recommended route or any route the user selects",
        panel: {
          kind: "code",
          heading: "send.ts",
          lines: [
            "const [best] = quotes;",
            "",
            "const receipt = await",
            "  router.send(best, { account });",
          ],
        },
      },
      {
        title: "Show the receipt",
        text: "Each result includes what was hidden and what remained public",
        panel: {
          kind: "code",
          heading: "receipt",
          lines: [
            "{",
            '  route: "hinkal",',
            "  hides: [",
            '    "sender", "receiver", "amount"',
            "  ],",
            '  leaks: ["Deposit into the pool"],',
            '  txHash: "0x9f3a…c21e",',
            "  simulated: false",
            "}",
          ],
        },
      },
    ],
  },
];
