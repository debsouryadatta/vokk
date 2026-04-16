import { NextResponse } from "next/server";
import { createProject } from "@vokk/shared/server/db";
import type { AutoEditPresetId, ExportPresetId } from "@vokk/shared";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    title?: string;
    autoEditPreset?: AutoEditPresetId;
    exportPreset?: ExportPresetId;
  };

  const project = createProject({
    title: body.title || "Untitled Short",
    autoEditPreset: body.autoEditPreset || "clean_explainer",
    exportPreset: body.exportPreset || "shorts_1080p"
  });

  return NextResponse.json({ project });
}
