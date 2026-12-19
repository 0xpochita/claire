import type { Metadata } from "next";

import { SwapScreen } from "@/features/payments";

export const metadata: Metadata = {
  title: "Claire · Swap",
};

export default function SwapPage() {
  return <SwapScreen />;
}
