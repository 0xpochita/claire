import "./globals.css";

import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Claire · Send stablecoins privately on any chain",
  description:
    "Claire compares private payment routes across chains, picks the best one for each payment and shows exactly what stays hidden and what leaks.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
