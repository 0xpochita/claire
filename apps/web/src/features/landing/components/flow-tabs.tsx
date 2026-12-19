"use client";

import { useState } from "react";

import { FLOWS } from "./flow-data";
import { FlowPanel } from "./flow-panel";
import styles from "./flow-tabs.module.css";

export function FlowTabs() {
  const [activeId, setActiveId] = useState(FLOWS[0]?.id);
  const active = FLOWS.find((flow) => flow.id === activeId) ?? FLOWS[0];

  return (
    <div className={styles.wrap}>
      <div className={styles.tabs} role="tablist" aria-label="Flows">
        {FLOWS.map((flow) => (
          <button
            key={flow.id}
            type="button"
            role="tab"
            id={`tab-${flow.id}`}
            aria-selected={flow.id === active?.id}
            aria-controls={`panel-${flow.id}`}
            className={styles.tab}
            onClick={() => setActiveId(flow.id)}
          >
            {flow.label}
          </button>
        ))}
      </div>
      {active && (
        <ol
          key={active.id}
          id={`panel-${active.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${active.id}`}
          className={styles.steps}
        >
          {active.steps.map((step, index) => (
            <li key={step.title} className={styles.step}>
              <div className={styles.stage}>
                <FlowPanel panel={step.panel} />
              </div>
              <span className={styles.number}>{index + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
