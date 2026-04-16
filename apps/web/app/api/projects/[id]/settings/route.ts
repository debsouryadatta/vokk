import { NextResponse } from "next/server";
import type { ExportPresetId } from "@vokk/shared";
import { EXPORT_PRESETS } from "@vokk/shared/constants";
import {
  getCaptionStyles,
  getMusicTrack,
  updateProjectCaptionPosition,
  updateProjectCaptionStyle,
  updateProjectExportPreset,
  updateProjectMusic
} from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json()) as {
    captionStyleId?: string;
    exportPresetId?: ExportPresetId;
    captionPositionXPct?: number;
    captionPositionPct?: number;
    bgMusicTrackId?: string | null;
    bgMusicVolume?: number;
  };

  if (body.captionStyleId) {
    const exists = getCaptionStyles().some((style) => style.id === body.captionStyleId);
    if (!exists) {
      return NextResponse.json({ error: "Caption style not found." }, { status: 404 });
    }

    const project = updateProjectCaptionStyle(id, body.captionStyleId);
    return NextResponse.json({ project });
  }

  if (body.exportPresetId) {
    const exists = EXPORT_PRESETS.some((preset) => preset.id === body.exportPresetId);
    if (!exists) {
      return NextResponse.json({ error: "Export preset not found." }, { status: 404 });
    }

    const project = updateProjectExportPreset(id, body.exportPresetId);
    return NextResponse.json({ project });
  }

  const hasCaptionPosition =
    typeof body.captionPositionXPct === "number" || typeof body.captionPositionPct === "number";
  if (hasCaptionPosition) {
    const project = updateProjectCaptionPosition(id, {
      captionPositionXPct: body.captionPositionXPct,
      captionPositionPct: body.captionPositionPct
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ project });
  }

  const hasMusicSetting = body.bgMusicTrackId !== undefined || typeof body.bgMusicVolume === "number";
  if (hasMusicSetting) {
    const track = typeof body.bgMusicTrackId === "string" ? getMusicTrack(body.bgMusicTrackId) : null;
    if (typeof body.bgMusicTrackId === "string" && !track) {
      return NextResponse.json({ error: "Music track not found." }, { status: 404 });
    }

    const project = updateProjectMusic(id, {
      bgMusicPath: body.bgMusicTrackId === undefined ? undefined : track?.local_path ?? null,
      bgMusicVolume: body.bgMusicVolume
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ project });
  }

  return NextResponse.json({ error: "No setting provided." }, { status: 400 });
}
