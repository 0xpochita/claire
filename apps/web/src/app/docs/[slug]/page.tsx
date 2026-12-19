import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocsArticle, findDocPage, getSlugParams } from "@/features/docs";

export const dynamicParams = false;

export function generateStaticParams() {
  return getSlugParams();
}

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const page = findDocPage((await params).slug);
  return page ? { title: `Claire Docs · ${page.title}`, description: page.description } : {};
}

export default async function DocPage({ params }: PageProps<"/docs/[slug]">) {
  const page = findDocPage((await params).slug);
  if (!page) {
    notFound();
  }
  return <DocsArticle page={page} />;
}
