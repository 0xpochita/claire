import { DOC_PAGES } from "../content/doc-pages";
import type { DocGroup, DocPage } from "../types";

export const INTRODUCTION_SLUG = "introduction";

export const DOCS_GITHUB_URL = "https://github.com/0xpochita/claire";

export function docHref(page: DocPage) {
  return page.slug === INTRODUCTION_SLUG ? "/docs" : `/docs/${page.slug}`;
}

export function editHref(page: DocPage) {
  return `${DOCS_GITHUB_URL}/blob/main/apps/web/src/features/docs/content/${page.slug}.ts`;
}

export function findDocPage(slug: string) {
  return DOC_PAGES.find((page) => page.slug === slug);
}

export function getDocPage(slug: string) {
  const page = findDocPage(slug);
  if (!page) {
    throw new Error(`Unknown docs page ${slug}`);
  }
  return page;
}

export function getSlugParams() {
  return DOC_PAGES.filter((page) => page.slug !== INTRODUCTION_SLUG).map((page) => ({
    slug: page.slug,
  }));
}

export function getAdjacentPages(page: DocPage) {
  const index = DOC_PAGES.indexOf(page);
  return { previous: DOC_PAGES[index - 1], next: DOC_PAGES[index + 1] };
}

export function getPageGroups() {
  const groups = new Map<DocGroup, DocPage[]>();
  for (const page of DOC_PAGES) {
    groups.set(page.group, [...(groups.get(page.group) ?? []), page]);
  }
  return [...groups].map(([group, pages]) => ({ group, pages }));
}

export function getSearchEntries() {
  return DOC_PAGES.flatMap((page) => {
    const href = docHref(page);
    return [
      { href, title: page.title, context: page.group, text: page.description },
      ...page.sections.map((section) => ({
        href: `${href}#${section.id}`,
        title: section.title,
        context: page.title,
        text: "",
      })),
    ];
  });
}
