import { NextResponse } from "next/server";
import { saveCustomAsset } from "@vokk/shared/server/broll";
import { getScenes, updateSceneBroll } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const formData = await request.formData();
  const sceneId = String(formData.get("sceneId") ?? "");
  const file = formData.get("file");
  const type = formData.get("type") === "image" ? "image" : "video";

  if (!sceneId || !(file instanceof File)) {
    return NextResponse.json({ error: "Missing scene or file." }, { status: 400 });
  }

  const localPath = await saveCustomAsset(id, sceneId, file, type);
  const scene = updateSceneBroll(id, sceneId, {
    broll_asset_path: localPath,
    broll_asset_type: type,
    broll_layout: "fullscreen",
    broll_start_frame: 0,
    needs_broll: true
  });

  if (!scene) {
    return NextResponse.json({ error: "Scene not found." }, { status: 404 });
  }

  return NextResponse.json({ scene, scenes: getScenes(id) });
}
