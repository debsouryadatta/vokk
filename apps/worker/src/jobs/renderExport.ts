import path from "node:path";
import { bundle } from "@remotion/bundler";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import { exportWithFfmpeg } from "@vokk/shared/server/ffmpeg";
import {
  getCuts,
  getProject,
  getProjectBundle,
  startProjectExport,
  updateProjectExport,
  updateProjectExportProgress
} from "@vokk/shared/server/db";
import { env, getRepoRoot } from "@vokk/shared/server/env";
import { projectPaths } from "@vokk/shared/server/files";
import type { RenderExportJob } from "@vokk/shared";

const REMOTION_PROGRESS_LOG_STEP = 0.05;
const EXPORT_PROGRESS_WRITE_STEP = 1;

export async function renderExportJob(data: RenderExportJob) {
  const project = getProject(data.projectId);
  if (!project?.original_path) {
    throw new Error("Project does not have an uploaded video.");
  }

  const reportProgress = createExportProgressReporter(project.id);
  startProjectExport(project.id);
  const paths = projectPaths(project.id);

  try {
    await renderWithRemotion(project.id, paths.exportVideo, reportProgress);
  } catch (error) {
    console.warn("Remotion render failed, falling back to FFmpeg export.", error);
    reportProgress(12, "Switching to FFmpeg fallback");
    await exportWithFfmpeg(
      project.original_path,
      paths.exportVideo,
      project.export_preset,
      project.bg_music_path,
      project.bg_music_volume,
      getCuts(project.id),
      (progress) => reportProgress(12 + progress * 86, "Encoding fallback MP4")
    );
  }

  reportProgress(99, "Finalizing MP4");
  updateProjectExport(project.id, paths.exportVideo);
}

async function renderWithRemotion(
  projectId: string,
  outputPath: string,
  onExportProgress: (progressPct: number, label: string) => void
) {
  onExportProgress(2, "Preparing renderer");
  const bundleData = getProjectBundle(projectId);
  if (!bundleData?.project.original_path) {
    throw new Error("Project bundle is missing render input.");
  }

  const captionStyle =
    bundleData.captionStyles.find((style) => style.id === bundleData.project.caption_style_id) ??
    bundleData.captionStyles[0];
  const entryPoint = path.join(getRepoRoot(), "apps", "web", "remotion-entry.ts");
  const serveUrl = await bundleRemotion(entryPoint);
  onExportProgress(8, "Loading composition");
  const webOrigin = env("VOKK_WEB_ORIGIN", "http://localhost:3000");
  const inputProps = {
    project: bundleData.project,
    videoSrc: `${webOrigin}/api/projects/${projectId}/media/original`,
    musicSrc: bundleData.project.bg_music_path
      ? `${webOrigin}/api/projects/${projectId}/media/music`
      : null,
    captions: bundleData.captions,
    captionStyle,
    overlays: bundleData.overlays,
    cuts: bundleData.cuts,
    scenes: bundleData.scenes.map((scene) => ({
      ...scene,
      broll_asset_url: scene.broll_asset_url?.startsWith("/")
        ? `${webOrigin}${scene.broll_asset_url}`
        : scene.broll_asset_url
    })),
    zooms: bundleData.zooms
  };

  const composition = await selectComposition({
    serveUrl,
    id: "VokkVideo",
    inputProps
  });
  onExportProgress(10, "Rendering frames");

  const timeoutSeconds = Number(env("REMOTION_EXPORT_TIMEOUT_SECONDS", "120"));
  const cancelRender = makeCancelSignal();
  let timedOut = false;
  let lastLoggedProgress = -REMOTION_PROGRESS_LOG_STEP;
  const timeout = setTimeout(() => {
    timedOut = true;
    console.warn(`Remotion export for ${projectId} exceeded ${timeoutSeconds}s; falling back to FFmpeg.`);
    cancelRender.cancel();
  }, timeoutSeconds * 1000);

  try {
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: outputPath,
      inputProps,
      concurrency: Number(env("REMOTION_CONCURRENCY", "2")),
      cancelSignal: cancelRender.cancelSignal,
      onProgress: ({ progress, renderedFrames }) => {
        onExportProgress(10 + progress * 88, "Rendering frames");
        if (progress === 1 || progress - lastLoggedProgress >= REMOTION_PROGRESS_LOG_STEP) {
          lastLoggedProgress = progress;
          console.log(
            `Remotion export ${projectId}: ${Math.round(progress * 100)}% (${renderedFrames}/${composition.durationInFrames} frames)`
          );
        }
      }
    });
  } catch (error) {
    if (timedOut) {
      throw new Error(`Remotion export timed out after ${timeoutSeconds}s.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function createExportProgressReporter(projectId: string) {
  let lastProgressPct = -EXPORT_PROGRESS_WRITE_STEP;
  let lastLabel = "";

  return (progressPct: number, label: string) => {
    const roundedProgressPct = Math.min(99, Math.max(0, Math.round(progressPct)));
    const nextProgressPct = Math.max(roundedProgressPct, lastProgressPct);
    const shouldWrite =
      nextProgressPct >= 99 ||
      nextProgressPct - lastProgressPct >= EXPORT_PROGRESS_WRITE_STEP ||
      label !== lastLabel;
    if (!shouldWrite) return;

    lastProgressPct = nextProgressPct;
    lastLabel = label;
    updateProjectExportProgress(projectId, nextProgressPct, label);
  };
}

async function bundleRemotion(entryPoint: string) {
  return bundle({
    entryPoint,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        alias: {
          ...config.resolve?.alias,
          "@": path.join(getRepoRoot(), "apps", "web")
        }
      }
    })
  });
}
