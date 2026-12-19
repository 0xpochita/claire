import type { ReactNode } from "react";

import { AppHeader } from "./app-header";
import styles from "./app-shell.module.css";
import { StatusBar } from "./status-bar";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    <div className={styles.app}>
      <AppHeader />
      <main className={styles.main}>{children}</main>
      <StatusBar />
    </div>
  );
}
