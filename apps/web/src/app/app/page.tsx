import type { Metadata } from "next";

import { SendScreen } from "@/features/payments";

export const metadata: Metadata = {
  title: "Claire · Send",
};

export default function SendPage() {
  return <SendScreen />;
}
