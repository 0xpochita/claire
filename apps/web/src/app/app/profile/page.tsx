import type { Metadata } from "next";

import { ProfileScreen } from "@/features/payments";

export const metadata: Metadata = {
  title: "Claire · Profile",
};

export default function ProfilePage() {
  return <ProfileScreen />;
}
