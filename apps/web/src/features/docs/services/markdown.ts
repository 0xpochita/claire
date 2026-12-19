import { SITE_URL } from "@/config/site";

import { DOC_PAGES } from "../content/doc-pages";
import type { DocBlock, DocPage } from "../types";
import { docHref, getPageGroups } from "./navigation";

const SUMMARY =
  "Claire is a private payments router for EVM chains. One SDK, @claire/router, quotes Privacy Pools, Hinkal, NEAR Intents, AnomaPay and Zama in parallel, ranks the answers by privacy, speed and cost, executes the chosen route and returns a privacy receipt that lists what stayed hidden, what stayed public and whom the user had to trust. Requests can travel through the Nym mixnet. The core rule: choose the route at entry, never hop between pools.";

const CALLOUT_LABELS = { note: "Note", tip: "Tip", warning: "Warning" } as const;

function tableCell(value: string) {
  return value.replaceAll("|", "\\|");
}

function blockToMarkdown(block: DocBlock) {
  switch (block.type) {
    case "paragraph":
      return block.text;
    case "heading":
      return `### ${block.text}`;
    case "list":
      return block.items
        .map((item, index) => `${block.ordered ? `${index + 1}.` : "-"} ${item}`)
        .join("\n");
    case "code":
      return `\`\`\`${block.language}\n${block.code}\n\`\`\``;
    case "table":
      return [
        `| ${block.head.map(tableCell).join(" | ")} |`,
        `| ${block.head.map(() => "---").join(" | ")} |`,
        ...block.rows.map((row) => `| ${row.map(tableCell).join(" | ")} |`),
      ].join("\n");
    case "callout": {
      const label = block.title
        ? `${CALLOUT_LABELS[block.tone]}: ${block.title}`
        : CALLOUT_LABELS[block.tone];
      return `> **${label}.** ${block.text}`;
    }
  }
}

function pageToMarkdown(page: DocPage) {
  return [
    `# ${page.title}`,
    `> ${page.description}`,
    ...page.intro.slice(0, 1),
    ...(page.figure
      ? [`![${page.figure.alt}](${SITE_URL}${page.figure.src})`, page.figure.caption]
      : []),
    ...page.intro.slice(1),
    ...page.sections.flatMap((section) => [
      `## ${section.title}`,
      ...section.blocks.map(blockToMarkdown),
    ]),
  ].join("\n\n");
}

export function buildLlmsTxt() {
  const groups = getPageGroups().map(({ group, pages }) =>
    [
      `## ${group}`,
      pages
        .map((page) => `- [${page.title}](${SITE_URL}${docHref(page)}): ${page.description}`)
        .join("\n"),
    ].join("\n\n"),
  );
  return [
    "# Claire",
    `> ${SUMMARY}`,
    `The app runs at ${SITE_URL}. The full documentation as a single markdown file is at [llms-full.txt](${SITE_URL}/llms-full.txt).`,
    ...groups,
  ].join("\n\n");
}

export function buildLlmsFullTxt() {
  const header = `# Claire documentation\n\n> ${SUMMARY}`;
  return [header, ...DOC_PAGES.map(pageToMarkdown)].join("\n\n---\n\n");
}
