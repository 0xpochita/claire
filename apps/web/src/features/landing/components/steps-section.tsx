import { FlowTabs } from "./flow-tabs";
import { SectionTitle } from "./section-title";
import styles from "./steps-section.module.css";

export function StepsSection() {
  return (
    <section id="how-it-works" className={styles.section} aria-labelledby="steps-title">
      <SectionTitle
        id="steps-title"
        eyebrow="How it works"
        title="How Claire handles"
        accent="every private payment"
        align="center"
      />
      <FlowTabs />
    </section>
  );
}
