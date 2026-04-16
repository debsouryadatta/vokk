import { notFound } from "next/navigation";
import { getProjectBundle } from "@vokk/shared/server/db";
import { EditorShell } from "@/components/editor/EditorShell";

export const dynamic = "force-dynamic";

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = getProjectBundle(id);
  if (!bundle) notFound();

  return <EditorShell initialBundle={bundle} />;
}
