import styles from "./section-title.module.css";

type SectionTitleProps = {
  eyebrow: string;
  title: string;
  accent?: string;
  description?: string;
  align?: "start" | "center";
  tone?: "light" | "dark";
  id?: string;
};

export function SectionTitle({
  eyebrow,
  title,
  accent,
  description,
  align = "start",
  tone = "light",
  id,
}: SectionTitleProps) {
  return (
    <div className={`${styles.wrap} ${styles[align]} ${styles[tone]}`}>
      <p className={styles.eyebrow} data-fade>
        {eyebrow}
      </p>
      <h2 id={id} className={styles.title} data-split>
        {title}
        {accent && (
          <>
            {" "}
            <span className={styles.accent}>{accent}</span>
          </>
        )}
      </h2>
      {description && (
        <p className={styles.description} data-fade>
          {description}
        </p>
      )}
    </div>
  );
}
