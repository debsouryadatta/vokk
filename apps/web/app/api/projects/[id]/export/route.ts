import { NextResponse } from "next/server";
import { enqueueRenderExport, getPendingRenderExportJobs, getWorkerCount } from "@vokk/shared/server/queue";
import { getProject, updateProjectStatus } from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const project = getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const pendingExportJobs = await getPendingRenderExportJobs(id);
  if (project.status === "exporting" || pendingExportJobs.length > 0) {
    return NextResponse.json(
      {
        error: "An export is already being handled for this project.",
        pendingExports: pendingExportJobs.length
      },
      { status: 409 }
    );
  }

  const workerCount = await getWorkerCount();
  if (workerCount === 0) {
    return NextResponse.json(
      {
        error: "The export worker is not running. Start the worker and try again."
      },
      { status: 503 }
    );
  }

  updateProjectStatus(id, "exporting");
  const renderExport = await enqueueRenderExport(id);
  if (renderExport.alreadyQueued) {
    return NextResponse.json(
      {
        error: "An export is already being handled for this project.",
        pendingExports: renderExport.existingJobs.length
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ ok: true, jobId: renderExport.job?.id ?? null });
}
