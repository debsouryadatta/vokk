import path from "node:path";
import { bundle } from "@remotion/bundler";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import { exportWithFfmpeg } from "@vokk/shared/server/ffmpeg";
import { getCuts, getProject, getProjectBundle, updateProjectExport, updateProjectStatus } from "@vokk/shared/server/db";
import { env, getRepoRoot } from "@vokk/shared/server/env";
import { projectPaths } from "@vokk/shared/server/files";
import type { RenderExportJob } from "@vokk/shared";

const REMOTION_PROGRESS_LOG_STEP = 0.05;

export async function renderExportJob(data: RenderExportJob) {
  const project = getProject(data.projectId);
  if (!project?.original_path) {
    throw new Error("Project does not have an uploaded video.");
  }

  updateProjectStatus(project.id, "exporting");
  const paths = projectPaths(project.id);

  try {
    await renderWithRemotion(project.id, paths.exportVideo);
  } catch (error) {
    console.warn("Remotion render failed, falling back to FFmpeg export.", error);
    await exportWithFfmpeg(
      project.original_path,
      paths.exportVideo,
      project.export_preset,
      project.bg_music_path,
      project.bg_music_volume,
      getCuts(project.id)
    );
  }

  updateProjectExport(project.id, paths.exportVideo);
}

async function renderWithRemotion(projectId: string, outputPath: string) {
  const bundleData = getProjectBundle(projectId);
  if (!bundleData?.project.original_path) {
    throw new Error("Project bundle is missing render input.");
  }

  const captionStyle =
    bundleData.captionStyles.find((style) => style.id === bundleData.project.caption_style_id) ??
    bundleData.captionStyles[0];
  const entryPoint = path.join(getRepoRoot(), "apps", "web", "remotion-entry.ts");
  const serveUrl = await bundleRemotion(entryPoint);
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
