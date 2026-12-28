import type { Metadata } from "next";

import { MonitorDetail } from "@/components/dashboard/monitor-detail";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Monitor · Sentinel",
};

export default async function MonitorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MonitorDetail monitorId={id} />;
}
