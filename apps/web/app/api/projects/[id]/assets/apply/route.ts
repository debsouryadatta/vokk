import { NextResponse } from "next/server";
import type { StockAsset } from "@vokk/shared";
import { downloadStockAsset } from "@vokk/shared/server/broll";
import { getScenes, updateSceneBroll } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    sceneId?: string;
    asset?: StockAsset;
  };

  if (!body.sceneId || !body.asset) {
    return NextResponse.json({ error: "Missing scene or asset." }, { status: 400 });
  }

  const localPath = await downloadStockAsset(id, body.sceneId, body.asset);
  const scene = updateSceneBroll(id, body.sceneId, {
    broll_asset_path: localPath,
    broll_asset_type: body.asset.type,
    broll_layout: "fullscreen",
    broll_start_frame: 0,
    needs_broll: true
  });

  if (!scene) {
    return NextResponse.json({ error: "Scene not found." }, { status: 404 });
  }

  return NextResponse.json({ scene, scenes: getScenes(id) });
}
