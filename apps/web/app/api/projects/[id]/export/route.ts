import { NextResponse } from "next/server";
import { enqueueRenderExport } from "@vokk/shared/server/queue";
import { getProject, updateProjectStatus } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const project = getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  updateProjectStatus(id, "exporting");
  await enqueueRenderExport(id);
  return NextResponse.json({ ok: true });
}
