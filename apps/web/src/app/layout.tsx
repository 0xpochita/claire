import "./globals.css";

import type { Metadata } from "next";
import { Saira_Semi_Condensed } from "next/font/google";
import localFont from "next/font/local";
import type { ReactNode } from "react";

const geistSans = localFont({
  src: "./fonts/geist-sans.woff",
  variable: "--font-geist-sans",
});

const geistMono = localFont({
  src: "./fonts/geist-mono.woff",
  variable: "--font-geist-mono",
});

const saira = Saira_Semi_Condensed({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Claire",
  description: "Autonomous cross-chain agents powered by NEAR Intents.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} ${saira.variable}`}>
        {children}
      </body>
    </html>
  );
}
