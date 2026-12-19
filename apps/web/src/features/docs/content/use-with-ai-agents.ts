import { SITE_URL } from "@/config/site";

import type { DocPage } from "../types";

const AGENT_PROMPT = `Integrate private payments into this app with @claire/router.

Read the Claire docs first: ${SITE_URL}/llms-full.txt

Requirements:
1. Create one router with createRouter({ network, provider, fetch, simulate, endpoints }).
2. Always call router.quote before router.send. Show every quote to the user with its fee, ETA, hides and leaks, and show the reason for every unavailable route.
3. Only send a quote whose status is "ready". Re-quote when expiresAt has passed.
4. Ship a simulate: true mode and run it before the first live payment.
5. Keep the 1Click JWT, the LiFi API key and private RPC URLs on the server. Add route handlers for /api/rpc/[chain-id], /api/lifi, /api/ipfs, /api/one-click and /api/prices, and pass them in endpoints.
6. Pass mixFetch from @nymproject/mix-fetch as the fetch option so every request goes through the Nym mixnet.
7. After a payment, show the privacy receipt: route, hides, leaks, trust, txHash and simulated.
8. Never move funds from one privacy route into another.`;

const AGENTS_SNIPPET = `## Private payments with @claire/router

- Docs for agents: ${SITE_URL}/llms-full.txt
- Create a single router with createRouter and reuse it.
- Quote before you send. Never call router.send without a fresh quote from router.quote whose status is "ready".
- Always render the receipt fields hides, leaks and trust next to txHash. Never claim more privacy than the receipt lists.
- Use simulate: true first. A simulated receipt has simulated: true and a fake txHash; never show it as a real payment.
- Keep ONE_CLICK_JWT, LIFI_API_KEY and RPC_URL_* on the server. Browser code only talks to /api/rpc, /api/lifi, /api/ipfs, /api/one-click and /api/prices through the endpoints option.
- Pass mixFetch from @nymproject/mix-fetch as the fetch option.
- Never route funds from one privacy pool into another. Choose the route at entry.`;

export const USE_WITH_AI_AGENTS_PAGE: DocPage = {
  slug: "use-with-ai-agents",
  title: "Use with AI agents",
  group: "Getting started",
  description:
    "Give your coding agent the Claire skill, the llms.txt docs or a ready-made prompt so it can integrate the router correctly.",
  intro: [
    "Coding agents write better integrations when they have accurate, current context. Claire ships that context in three forms: an agent skill that loads on demand, plain text versions of these docs at `/llms.txt` and `/llms-full.txt`, and a ready-made prompt you can paste into any agent. Use whichever your tool supports, or combine them.",
  ],
  sections: [
    {
      id: "install-the-skill",
      title: "Install the agent skill",
      blocks: [
        {
          type: "paragraph",
          text: "The `claire-router` skill lives in the monorepo at `skills/claire-router`. It contains a `SKILL.md` entry point with the router API, the routes table and an integration recipe, plus `references/` files for proxies, routes and troubleshooting. Agents that support skills load it automatically when a task mentions Claire or private payments.",
        },
        { type: "heading", text: "Claude Code" },
        {
          type: "paragraph",
          text: "Copy the skill into your project's `.claude/skills` folder. Replace `<claire-repo>` with the path to your clone of the Claire repository.",
        },
        {
          type: "code",
          language: "bash",
          title: "Terminal",
          code: "mkdir -p .claude/skills && cp -R <claire-repo>/skills/claire-router .claude/skills/",
        },
        { type: "heading", text: "Any agent with the skills CLI" },
        {
          type: "paragraph",
          text: "The open [skills CLI](https://github.com/vercel-labs/skills) installs skills straight from a GitHub repository for Claude Code, Cursor, Codex and other agents. Pick the agent with `-a`, or leave it out to choose interactively.",
        },
        {
          type: "code",
          language: "bash",
          title: "Terminal",
          code: "npx skills add 0xpochita/claire --skill claire-router -a claude-code",
        },
      ],
    },
    {
      id: "llms-txt",
      title: "Point the agent at llms.txt",
      blocks: [
        {
          type: "paragraph",
          text: "Every page of these docs is also served as plain markdown, generated from the same source so it never drifts from what you read here.",
        },
        {
          type: "table",
          head: ["File", "Contents", "Use it when"],
          rows: [
            [
              "[`/llms.txt`](/llms.txt)",
              "A short summary and a link to every page with a one line description",
              "The agent can fetch pages on demand",
            ],
            [
              "[`/llms-full.txt`](/llms-full.txt)",
              "Every page in full, as one markdown file",
              "You want to load all context up front",
            ],
          ],
        },
        { type: "heading", text: "Cursor and other editors" },
        {
          type: "paragraph",
          text: "In Cursor, open **Settings**, then **Indexing & Docs**, add `${SITE_URL}/llms-full.txt` as a docs source and reference it with `@Docs` in chat. Editors without a docs index can read the same URL when you paste it into the conversation. Pair it with the AGENTS.md snippet below so the rules apply to every task.",
        },
      ],
    },
    {
      id: "agents-md",
      title: "Add rules to AGENTS.md",
      blocks: [
        {
          type: "paragraph",
          text: "Most agents read an `AGENTS.md` file at the root of the repository. Paste this snippet into it to keep every future change consistent with how Claire is meant to be used.",
        },
        { type: "code", language: "md", title: "AGENTS.md", code: AGENTS_SNIPPET },
      ],
    },
    {
      id: "integration-prompt",
      title: "Copy the integration prompt",
      blocks: [
        {
          type: "paragraph",
          text: "If you would rather start from a single message, paste this prompt into your agent. It describes the full integration, including the safety rules.",
        },
        { type: "code", language: "text", title: "Prompt", code: AGENT_PROMPT },
        {
          type: "callout",
          tone: "tip",
          text: `The prompt points at the hosted docs on ${SITE_URL}. If you self-host the docs, replace that address with your own, or with \`http://localhost:3000\` on a local checkout.`,
        },
      ],
    },
    {
      id: "review-the-result",
      title: "Review what the agent wrote",
      blocks: [
        {
          type: "paragraph",
          text: "Agents are fast but not careful by default. Before you ship, check these points yourself:",
        },
        {
          type: "list",
          items: [
            "No API key or private RPC URL appears in client code or in a `NEXT_PUBLIC_` variable.",
            "Unavailable quotes are shown with their reason instead of being hidden.",
            "The receipt view shows `hides`, `leaks` and `trust`, and marks simulated receipts clearly.",
            "No code path withdraws from one route and deposits into another.",
          ],
        },
      ],
    },
  ],
};
