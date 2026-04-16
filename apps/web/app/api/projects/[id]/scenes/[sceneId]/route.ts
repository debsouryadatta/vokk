import { NextResponse } from "next/server";
import type { Scene } from "@vokk/shared";
import { getScenes, updateSceneBroll, updateSceneEffects } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; sceneId: string }> }
) {
  const { id, sceneId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Partial<Scene>;

  let scene =
    body.visual_filter || body.transition_in || body.transition_out
      ? updateSceneEffects(id, sceneId, {
          visual_filter: body.visual_filter,
          transition_in: body.transition_in,
          transition_out: body.transition_out
        })
      : getScenes(id).find((item) => item.id === sceneId) ?? null;

  if (
    "broll_asset_path" in body ||
    "broll_asset_type" in body ||
    "broll_layout" in body ||
    "broll_position_x" in body ||
    "broll_position_y" in body ||
    "broll_zoom" in body ||
    "broll_start_frame" in body ||
    "broll_search_query" in body ||
    "needs_broll" in body ||
    "broll_intent" in body ||
    "broll_reason" in body ||
    "broll_start_time" in body ||
    "broll_end_time" in body
  ) {
    scene = updateSceneBroll(id, sceneId, {
      broll_asset_path: body.broll_asset_path,
      broll_asset_type: body.broll_asset_type,
      broll_layout: body.broll_layout,
      broll_position_x: body.broll_position_x,
      broll_position_y: body.broll_position_y,
      broll_zoom: body.broll_zoom,
      broll_start_frame: body.broll_start_frame,
      broll_search_query: body.broll_search_query,
      needs_broll: body.needs_broll,
      broll_intent: body.broll_intent,
      broll_reason: body.broll_reason,
      broll_start_time: body.broll_start_time,
      broll_end_time: body.broll_end_time
    });
  }

  if (!scene) {
    return NextResponse.json({ error: "Scene not found" }, { status: 404 });
  }

  return NextResponse.json({ scene, scenes: getScenes(id) });
}
