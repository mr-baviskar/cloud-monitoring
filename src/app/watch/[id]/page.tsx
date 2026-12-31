import { FocusView } from "@/components/focus/focus-view";

export default async function WatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FocusView id={id} />;
}
