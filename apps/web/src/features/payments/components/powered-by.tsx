import { BrandLogo } from "@/components/brand-logo";

import { ROUTES } from "../services/catalog";
import styles from "./powered-by.module.css";

export function PoweredBy() {
  return (
    <p className={styles.powered}>
      Powered by private router
      <span className={styles.logos} aria-label={ROUTES.map((route) => route.name).join(", ")}>
        {ROUTES.map((route) => (
          <BrandLogo key={route.id} name={route.logo} size={16} className={styles.logo} />
        ))}
      </span>
    </p>
  );
}
