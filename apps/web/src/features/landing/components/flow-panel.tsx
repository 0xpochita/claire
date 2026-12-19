import { BrandLogo } from "@/components/brand-logo";

import type { Panel } from "./flow-data";
import styles from "./flow-panel.module.css";

type FlowPanelProps = {
  panel: Panel;
};

export function FlowPanel({ panel }: FlowPanelProps) {
  return (
    <div className={`${styles.panel} ${panel.kind === "code" ? styles.dark : ""}`}>
      <p className={styles.heading}>{panel.heading}</p>
      {panel.kind === "rows" && (
        <>
          <dl className={styles.rows}>
            {panel.rows.map((row) => (
              <div key={row.label} className={styles.row}>
                <dt>{row.label}</dt>
                <dd className={row.tone ? styles[row.tone] : undefined}>
                  {row.logo && <BrandLogo name={row.logo} size={14} className={styles.logo} />}
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
          {panel.action && <span className={styles.action}>{panel.action}</span>}
        </>
      )}
      {panel.kind === "routes" && (
        <ul className={styles.routes}>
          {panel.routes.map((route) => (
            <li key={route.label} className={route.best ? styles.best : undefined}>
              <BrandLogo name={route.logo} size={22} className={styles.logo} />
              <span className={styles.routeText}>
                <strong>{route.label}</strong>
                <small>{route.meta}</small>
              </span>
              {route.best && <span className={styles.tag}>Best</span>}
            </li>
          ))}
        </ul>
      )}
      {panel.kind === "code" && (
        <pre className={styles.code}>
          {panel.lines.map((line, index) => (
            <span key={index}>{line || " "}</span>
          ))}
        </pre>
      )}
    </div>
  );
}
