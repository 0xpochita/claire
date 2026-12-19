import type { Metadata } from "next";

import { YieldScreen } from "@/features/payments";

export const metadata: Metadata = {
  title: "Claire · Yield",
};

export default function YieldPage() {
  return <YieldScreen />;
}
