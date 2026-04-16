import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { enqueueProcessVideo } from "@vokk/shared/server/queue";
import { extensionForUpload, projectPaths } from "@vokk/shared/server/files";
import { getProject, markProjectUploaded } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const project = getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing video file." }, { status: 400 });
  }

  const ext = extensionForUpload(file.name);
  const paths = projectPaths(id);
  const targetPath = path.join(paths.uploadDir, `original${ext}`);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(targetPath, buffer);

  markProjectUploaded(id, targetPath);
  await enqueueProcessVideo(id);

  return NextResponse.json({ ok: true, projectId: id });
}
