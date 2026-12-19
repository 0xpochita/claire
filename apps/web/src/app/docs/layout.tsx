import type { ReactNode } from "react";

import { DocsShell } from "@/features/docs";

export default function DocsLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <DocsShell>{children}</DocsShell>;
}
