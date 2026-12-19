import styles from "./status-bar.module.css";

const STATS = [
  { label: "Routes", value: "5" },
  { label: "Chains", value: "4" },
  { label: "Mixnet", value: "Online · 5 hops" },
  { label: "Shielded volume", value: "$18,402,117" },
];

export function StatusBar() {
  return (
    <footer className={styles.bar}>
      <div className={styles.stats}>
        <span className={styles.block}>
          <span className={styles.dot} />
          54298352
        </span>
        {STATS.map((stat) => (
          <span key={stat.label} className={styles.stat}>
            {stat.label}: {stat.value}
          </span>
        ))}
      </div>
      <span className={styles.version}>Ver. 0.1.0</span>
    </footer>
  );
}
