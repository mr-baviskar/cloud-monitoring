import type { Metadata } from "next";

import { IncidentsView } from "@/components/dashboard/incidents-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Incidents · Sentinel",
};

export default function IncidentsPage() {
  return <IncidentsView />;
}
