import { NextResponse } from "next/server";
import type { Scene } from "@vokk/shared";
import { getScenes, updateSceneEffects } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; sceneId: string }> }
) {
  const { id, sceneId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Partial<
    Pick<Scene, "visual_filter" | "transition_in" | "transition_out">
  >;

  const scene = updateSceneEffects(id, sceneId, {
    visual_filter: body.visual_filter,
    transition_in: body.transition_in,
    transition_out: body.transition_out
  });

  if (!scene) {
    return NextResponse.json({ error: "Scene not found" }, { status: 404 });
  }

  return NextResponse.json({ scene, scenes: getScenes(id) });
}
