import type { Metadata } from "next";

import { SettingsView } from "@/components/dashboard/settings-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings · Sentinel",
};

export default function SettingsPage() {
  return <SettingsView />;
}
