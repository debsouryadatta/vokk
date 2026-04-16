import { NextResponse } from "next/server";
import { autoPlaceBroll } from "@vokk/shared/server/broll";
import { getProject, getScenes, markProjectDraftChanged, replaceScenes } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const project = getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const scenes = getScenes(id);
  const nextScenes = await autoPlaceBroll(project, scenes);
  replaceScenes(id, nextScenes);
  markProjectDraftChanged(id);

  return NextResponse.json({ scenes: getScenes(id) });
}
