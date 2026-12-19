import type { Metadata } from "next";

import { DocsArticle, getDocPage, INTRODUCTION_SLUG } from "@/features/docs";

const page = getDocPage(INTRODUCTION_SLUG);

export const metadata: Metadata = {
  title: "Claire Docs",
  description: page.description,
};

export default function DocsPage() {
  return <DocsArticle page={page} />;
}
