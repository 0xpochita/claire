export type DocGroup = "Getting started" | "SDK reference" | "Routes" | "Privacy";

export type CalloutTone = "note" | "tip" | "warning";

export type DocBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; text: string }
  | { type: "list"; items: string[]; ordered?: boolean }
  | { type: "code"; code: string; language: string; title?: string }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "callout"; tone: CalloutTone; text: string; title?: string };

export type DocSection = {
  id: string;
  title: string;
  blocks: DocBlock[];
};

export type DocFigure = {
  src: string;
  alt: string;
  caption: string;
};

export type DocPage = {
  slug: string;
  title: string;
  group: DocGroup;
  description: string;
  intro: string[];
  figure?: DocFigure;
  sections: DocSection[];
};
