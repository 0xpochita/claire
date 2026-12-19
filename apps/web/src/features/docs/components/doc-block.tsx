import type { DocBlock as DocBlockData } from "../types";
import { CodeBlock } from "./code-block";
import styles from "./doc-block.module.css";
import { InlineText } from "./inline-text";

const CALLOUT_LABELS = { note: "Note", tip: "Tip", warning: "Warning" } as const;

type DocBlockProps = {
  block: DocBlockData;
};

export function DocBlock({ block }: DocBlockProps) {
  switch (block.type) {
    case "paragraph":
      return (
        <p className={styles.paragraph}>
          <InlineText text={block.text} />
        </p>
      );
    case "heading":
      return <h3 className={styles.heading}>{block.text}</h3>;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List className={styles.list}>
          {block.items.map((item) => (
            <li key={item}>
              <InlineText text={item} />
            </li>
          ))}
        </List>
      );
    }
    case "code":
      return <CodeBlock code={block.code} language={block.language} title={block.title} />;
    case "table":
      return (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                {block.head.map((cell) => (
                  <th key={cell} scope="col">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, index) => (
                    <td key={index}>
                      <InlineText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "callout":
      return (
        <aside
          className={
            block.tone === "warning" ? `${styles.callout} ${styles.warning}` : styles.callout
          }
        >
          <p className={styles.calloutLabel}>
            {block.title
              ? `${CALLOUT_LABELS[block.tone]} · ${block.title}`
              : CALLOUT_LABELS[block.tone]}
          </p>
          <p className={styles.calloutText}>
            <InlineText text={block.text} />
          </p>
        </aside>
      );
  }
}
