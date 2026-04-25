import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import type { StockAsset } from "@vokk/shared";
import {
  downloadStockAsset,
  isStockAssetLongEnoughForScene,
  isVideoDurationLongEnoughForScene,
  shortBrollDurationMessage
} from "@vokk/shared/server/broll";
import { getScenes, updateSceneBroll } from "@vokk/shared/server/db";
import { probeDuration } from "@vokk/shared/server/ffmpeg";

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

  const targetScene = getScenes(id).find((scene) => scene.id === body.sceneId);
  if (!targetScene) {
    return NextResponse.json({ error: "Scene not found." }, { status: 404 });
  }

  if (!isStockAssetLongEnoughForScene(body.asset, targetScene)) {
    return NextResponse.json(
      { error: shortBrollDurationMessage(targetScene, body.asset.duration_seconds) },
      { status: 409 }
    );
  }

  const localPath = await downloadStockAsset(id, body.sceneId, body.asset);
  if (body.asset.type === "video" && body.asset.duration_seconds === null) {
    const duration = await probeDuration(localPath).catch(() => 0);
    if (!isVideoDurationLongEnoughForScene(duration, targetScene)) {
      await fs.unlink(localPath).catch(() => undefined);
      return NextResponse.json(
        { error: shortBrollDurationMessage(targetScene, duration) },
        { status: 409 }
      );
    }
  }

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
