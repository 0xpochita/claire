import styles from "./code-block.module.css";
import { CopyCodeButton } from "./copy-code-button";

const WRAPPED = new Set(["md", "text"]);

type CodeBlockProps = {
  code: string;
  language: string;
  title?: string;
};

export function CodeBlock({ code, language, title }: CodeBlockProps) {
  return (
    <figure className={styles.block}>
      <figcaption className={styles.bar}>
        <span className={styles.title}>{title ?? language}</span>
        <CopyCodeButton value={code} />
      </figcaption>
      <pre
        className={WRAPPED.has(language) ? `${styles.pre} ${styles.wrap}` : styles.pre}
        tabIndex={0}
      >
        <code>{code}</code>
      </pre>
    </figure>
  );
}
