import Link from "next/link";

import { docHref, editHref, getAdjacentPages } from "../services/navigation";
import type { DocPage } from "../types";
import { DocBlock } from "./doc-block";
import { DocFigure } from "./doc-figure";
import styles from "./docs-article.module.css";
import { InlineText } from "./inline-text";

type DocsArticleProps = {
  page: DocPage;
};

export function DocsArticle({ page }: DocsArticleProps) {
  const { previous, next } = getAdjacentPages(page);

  return (
    <div className={styles.layout}>
      <article className={styles.article}>
        <header className={styles.header}>
          <p className={styles.crumbs}>
            <Link href="/docs">Docs</Link>
            <span aria-hidden="true">/</span>
            <span>{page.group}</span>
          </p>
          <h1 className={styles.title}>{page.title}</h1>
          <p className={styles.description}>{page.description}</p>
        </header>
        <div className={styles.body}>
          {page.intro.map((text, index) => (
            <div key={text} className={styles.introBlock}>
              <p className={styles.intro}>
                <InlineText text={text} />
              </p>
              {index === 0 && page.figure && <DocFigure figure={page.figure} priority />}
            </div>
          ))}
          {page.sections.map((section) => (
            <section key={section.id} className={styles.section} aria-labelledby={section.id}>
              <h2 id={section.id} className={styles.sectionTitle}>
                <a href={`#${section.id}`}>{section.title}</a>
              </h2>
              {section.blocks.map((block, index) => (
                <DocBlock key={index} block={block} />
              ))}
            </section>
          ))}
        </div>
        <nav className={styles.pager} aria-label="Pagination">
          {previous && (
            <Link href={docHref(previous)} className={styles.pagerLink}>
              <small>Previous</small>
              <span>{previous.title}</span>
            </Link>
          )}
          {next && (
            <Link href={docHref(next)} className={`${styles.pagerLink} ${styles.pagerNext}`}>
              <small>Next</small>
              <span>{next.title}</span>
            </Link>
          )}
        </nav>
      </article>
      <aside className={styles.toc} aria-label="On this page">
        <p className={styles.tocTitle}>On this page</p>
        <ul>
          {page.sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>{section.title}</a>
            </li>
          ))}
        </ul>
        <a href={editHref(page)} className={styles.edit}>
          Edit this page on GitHub
        </a>
      </aside>
    </div>
  );
}
