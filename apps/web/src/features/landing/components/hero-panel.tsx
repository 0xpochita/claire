import styles from "./hero-panel.module.css";

type HeroPanelProps = {
  side: "left" | "right";
};

export function HeroPanel({ side }: HeroPanelProps) {
  return (
    <div className={`${styles.wrapper} ${styles[side]}`} aria-hidden="true">
      <div className={styles.glow}>
        <div className={styles.panel} />
      </div>
      <span className={`${styles.streak} ${styles.streakOne}`} />
      <span className={`${styles.streak} ${styles.streakTwo}`} />
      <span className={`${styles.streak} ${styles.streakThree}`} />
    </div>
  );
}
