import type { ReactNode } from "react";

import { DocsHeader } from "./docs-header";
import styles from "./docs-shell.module.css";
import { DocsSidebar } from "./docs-sidebar";

type DocsShellProps = {
  children: ReactNode;
};

export function DocsShell({ children }: DocsShellProps) {
  return (
    <div className={styles.shell}>
      <DocsHeader />
      <div className={styles.columns}>
        <div className={styles.sidebar}>
          <DocsSidebar />
        </div>
        <main className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
