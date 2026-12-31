import type { Metadata } from "next";

import { AnalyticsView } from "@/components/dashboard/analytics-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Analytics · Sentinel",
};

export default function AnalyticsPage() {
  return <AnalyticsView />;
}
