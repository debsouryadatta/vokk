import express, { type NextFunction, type Request, type RequestHandler, type Response } from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { vokkConfig } from "../shared/config";
import { VokkUserError } from "../shared/errors";
import { clearActiveMediaTokens, clearAllMediaTokens, handleMediaRequest, registerMedia } from "./media";
import { getJobState, startJob } from "./jobs";
import { downloadPexelsAsset, searchPexels, thumbnailDataUrl } from "./pexels";
import { HttpError, badRequest, validateAddLocalBrollInput, validateApiKey, validateApplyStockBrollInput, validateCreateCaptionInput, validateCreateCutInput, validateCreateCutInputs, validateCreateProjectInput, validateEnum, validateId, validateImportTranscriptInput, validateStockSearchInput, validateUpdateCaptionInput, validateUpdateCutInput, validateUpdateProjectInput } from "./validate";
import type { LocalStore, EditSnapshot } from "./localStore";
import type { LocalLogger } from "./logger";
import type { AppProjectBundle } from "../shared/api";

const MAX_VIDEO_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_BROLL_UPLOAD_BYTES = 800 * 1024 * 1024;
const VIDEO_EXTENSIONS = [".mp4", ".mov", ".webm"];
const BROLL_EXTENSIONS = [".mp4", ".mov", ".webm", ".m4v", ".jpg", ".jpeg", ".png", ".gif", ".webp"];
const HISTORY_LIMIT = 100;

export type VokkApp = {
  app: express.Express;
  shutdown: () => void;
};

export type CreateAppOptions = {
  store: LocalStore;
  logger: LocalLogger;
  /** Built client to serve alongside the API; null while Vite serves the UI. */
  clientDir?: string | null;
  /** Browser origins allowed to call the API. Defaults to the configured ports. */
  allowedOrigins?: string[];
  /** Set when bound beyond loopback, so LAN addresses are accepted as well. */
  lanMode?: boolean;
  /** Ports a LAN browser may reach the app on. */
  ports?: number[];
};

export function createApp(options: CreateAppOptions): VokkApp {
  const { store, logger } = options;
  const allowedOrigins = options.allowedOrigins ?? defaultAllowedOrigins();
  const ports = options.ports ?? [vokkConfig.apiPort, vokkConfig.devPort];

  const allowedImportPaths = new Set<string>();
  const activeExports = new Set<string>();
  const activeExportCancellers = new Map<string, () => void>();
  const activeEditPlans = new Set<string>();
  const activeTranscriptions = new Set<string>();
  // Per-project undo/redo stacks of edit snapshots, kept in server memory.
  const projectHistories = new Map<string, { undo: EditSnapshot[]; redo: EditSnapshot[] }>();

  const logInfo = (event: string, details: Record<string, unknown> = {}) => logger.info(event, details);
  const logError = (event: string, error: unknown, details: Record<string, unknown> = {}) => logger.error(event, error, details);

  const app = express();
  app.disable("x-powered-by");
  app.use(guardLocalRequest({ allowedOrigins, lanMode: options.lanMode ?? false, ports }));

  const api = express.Router();

  // Uploads stream straight to disk, so they must not go through the JSON body parser.
  api.post("/uploads", route(async (request) => {
    const kind = validateEnum(request.query.kind, ["video", "broll"], "Upload kind");
    const fileName = path.basename(String(request.header("x-vokk-filename") ?? "upload")).slice(-160) || "upload";
    const extension = path.extname(fileName).toLowerCase();
    const allowedExtensions = kind === "video" ? VIDEO_EXTENSIONS : BROLL_EXTENSIONS;
    if (!allowedExtensions.includes(extension)) {
      throw badRequest(
        kind === "video"
          ? "Choose an MP4, MOV or WebM video."
          : "Choose a video (mp4, mov, webm) or image (jpg, png, gif, webp) file."
      );
    }

    const maxBytes = kind === "video" ? MAX_VIDEO_UPLOAD_BYTES : MAX_BROLL_UPLOAD_BYTES;
    const declaredBytes = Number(request.header("content-length") ?? 0);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      throw new HttpError(`That file is larger than the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`, 413);
    }

    const destination = store.newUploadPath(fileName);
    let received = 0;
    request.on("data", (chunk: Buffer) => {
      received += chunk.length;
      if (received > maxBytes) request.destroy(new HttpError("Upload is larger than the allowed limit.", 413));
    });

    try {
      await pipeline(request, fs.createWriteStream(destination));
    } catch (error) {
      fs.rmSync(destination, { force: true });
      throw error;
    }

    if (kind === "video") allowedImportPaths.add(path.resolve(destination));
    store.pruneUploads();
    logInfo("upload.received", { kind, sizeBytes: received });
    return { path: destination, name: fileName, sizeBytes: received };
  }));

  api.use(express.json({ limit: "4mb" }));

  api.get("/state", route(() => store.getState(registerMedia)));

  api.post("/projects", route((request) => {
    const input = validateCreateProjectInput(request.body);
    if (input.sourcePath) input.sourcePath = assertAllowedImportPath(input.sourcePath);
    const project = store.createProject(input);
    logInfo("project.created", { projectId: project.id, hasSource: Boolean(project.original_path) });
    return project;
  }));

  api.get("/projects/:projectId", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    clearActiveMediaTokens();
    return attachHistory(projectId, store.getProjectBundle(projectId, registerMedia));
  }));

  api.patch("/projects/:projectId", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const input = validateUpdateProjectInput(request.body);
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.updateProject(projectId, input);
      logInfo("project.updated", { projectId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.delete("/projects/:projectId", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    assertNoActiveProjectJob(projectId);
    const deleted = store.deleteProject(projectId);
    projectHistories.delete(projectId);
    logInfo("project.deleted", { projectId, deleted });
    return deleted;
  }));

  api.post("/projects/:projectId/captions", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const input = validateCreateCaptionInput(request.body);
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.createCaption(projectId, input);
      logInfo("caption.created", { projectId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.patch("/projects/:projectId/captions/:captionId", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const captionId = validateId(request.params.captionId, "Caption");
    const input = validateUpdateCaptionInput(request.body);
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.updateCaption(projectId, captionId, input);
      logInfo("caption.updated", { projectId, captionId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.delete("/projects/:projectId/captions/:captionId", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const captionId = validateId(request.params.captionId, "Caption");
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.deleteCaption(projectId, captionId);
      logInfo("caption.deleted", { projectId, captionId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.post("/projects/:projectId/captions/:captionId/merge-next", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const captionId = validateId(request.params.captionId, "Caption");
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.mergeCaptionWithNext(projectId, captionId);
      logInfo("caption.merged", { projectId, captionId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.post("/projects/:projectId/captions/generate", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    assertNoActiveProjectJob(projectId);
    return { jobId: startJob(() => mutateWithHistory(projectId, () => generateCaptions(projectId))) };
  }));

  api.post("/projects/:projectId/transcript", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const input = validateImportTranscriptInput(request.body);
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.importTranscript(projectId, input);
      logInfo("transcript.imported", { projectId, captions: result?.captions.length ?? 0 });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.post("/projects/:projectId/cuts", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const input = validateCreateCutInput(request.body);
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.createCut(projectId, input);
      logInfo("cut.created", { projectId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.post("/projects/:projectId/cuts/batch", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const inputs = validateCreateCutInputs(request.body);
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.createCuts(projectId, inputs);
      logInfo("cuts.created", { projectId, count: inputs.length });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.patch("/projects/:projectId/cuts/:cutId", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const cutId = validateId(request.params.cutId, "Cut");
    const input = validateUpdateCutInput(request.body);
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.updateCut(projectId, cutId, input);
      logInfo("cut.updated", { projectId, cutId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.delete("/projects/:projectId/cuts/:cutId", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const cutId = validateId(request.params.cutId, "Cut");
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.deleteCut(projectId, cutId);
      logInfo("cut.deleted", { projectId, cutId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.post("/projects/:projectId/undo", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    assertNoActiveProjectJob(projectId);
    const history = historyFor(projectId);
    const previous = history.undo.pop();
    if (!previous) return attachHistory(projectId, freshProjectBundle(projectId));
    const current = store.captureEditSnapshot(projectId);
    try {
      const restored = store.restoreEditSnapshot(projectId, previous);
      if (!restored) {
        history.undo.push(previous);
        return attachHistory(projectId, freshProjectBundle(projectId));
      }
    } catch (error) {
      history.undo.push(previous);
      throw error;
    }
    if (current) {
      history.redo.push(current);
      if (history.redo.length > HISTORY_LIMIT) history.redo.shift();
    }
    logInfo("history.undo", { projectId, undoLeft: history.undo.length });
    return attachHistory(projectId, freshProjectBundle(projectId));
  }));

  api.post("/projects/:projectId/redo", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    assertNoActiveProjectJob(projectId);
    const history = historyFor(projectId);
    const next = history.redo.pop();
    if (!next) return attachHistory(projectId, freshProjectBundle(projectId));
    const current = store.captureEditSnapshot(projectId);
    try {
      const restored = store.restoreEditSnapshot(projectId, next);
      if (!restored) {
        history.redo.push(next);
        return attachHistory(projectId, freshProjectBundle(projectId));
      }
    } catch (error) {
      history.redo.push(next);
      throw error;
    }
    if (current) {
      history.undo.push(current);
      if (history.undo.length > HISTORY_LIMIT) history.undo.shift();
    }
    logInfo("history.redo", { projectId, redoLeft: history.redo.length });
    return attachHistory(projectId, freshProjectBundle(projectId));
  }));

  api.post("/projects/:projectId/stock/search", route(async (request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const input = validateStockSearchInput(request.body);
    const apiKey = store.getPexelsKey();
    if (!apiKey) throw badRequest("Add your Pexels API key first.");
    const project = store.getProject(projectId);
    if (!project) throw new HttpError("Project not found.", 404);
    const orientation =
      project.aspect_ratio === "16:9" ? "landscape" : project.aspect_ratio === "1:1" ? "square" : "portrait";
    const assets = await searchPexels({ apiKey, query: input.query, type: input.type, orientation, perPage: 18 });
    // Thumbnails ride along as data URLs because media tokens are recycled on
    // every bundle refresh, which would break an open search grid mid-session.
    const thumbsDir = path.join(store.settings.vokkHome, "cache", "stock-thumbs");
    const withThumbnails = await Promise.all(
      assets.map(async (asset) => ({ ...asset, thumbnail_url: await thumbnailDataUrl(thumbsDir, asset.thumbnail_url) }))
    );
    logInfo("stock.searched", { projectId, type: input.type, count: withThumbnails.length });
    return withThumbnails;
  }));

  api.post("/projects/:projectId/brolls/stock", route(async (request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const input = validateApplyStockBrollInput(request.body);
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, async () => {
      const extension = input.asset.type === "video" ? ".mp4" : imageExtensionFromUrl(input.asset.download_url);
      const destination = store.newBrollAssetPath(projectId, `${input.asset.id}${extension}`);
      await downloadPexelsAsset(input.asset.download_url, destination);
      const result = store.createBroll(projectId, {
        startTime: input.startTime,
        endTime: input.endTime,
        assetPath: destination,
        assetType: input.asset.type,
        provider: "pexels",
        title: input.asset.title,
        author: input.asset.author,
        sourceUrl: input.asset.source_url,
        searchQuery: input.query
      });
      logInfo("broll.applied", { projectId, assetId: input.asset.id, type: input.asset.type });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.post("/projects/:projectId/brolls/local", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const input = validateAddLocalBrollInput(request.body);
    assertNoActiveProjectJob(projectId);
    const sourcePath = store.assertInsideVokk(input.uploadPath);
    return mutateWithHistory(projectId, () => {
      const imported = store.importLocalBrollFile(projectId, sourcePath);
      fs.rmSync(sourcePath, { force: true });
      const result = store.createBroll(projectId, {
        startTime: input.startTime,
        endTime: input.endTime,
        assetPath: imported.assetPath,
        assetType: imported.assetType,
        provider: "local",
        title: path.basename(sourcePath).replace(/^[0-9a-f-]{36}-/i, "")
      });
      logInfo("broll.local_added", { projectId, type: imported.assetType });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.delete("/projects/:projectId/brolls/:brollId", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const brollId = validateId(request.params.brollId, "B-roll");
    assertNoActiveProjectJob(projectId);
    return mutateWithHistory(projectId, () => {
      const result = store.removeBroll(projectId, brollId);
      logInfo("broll.removed", { projectId, brollId });
      return result ? freshProjectBundle(projectId) : null;
    });
  }));

  api.post("/projects/:projectId/export", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    if (activeExports.has(projectId)) {
      logInfo("export.duplicate_rejected", { projectId });
      throw badRequest("This project is already exporting.");
    }
    if (activeEditPlans.has(projectId)) throw badRequest("An AI edit plan is running for this project. Wait for it to finish.");
    return { jobId: startJob(() => exportProject(projectId)) };
  }));

  api.post("/projects/:projectId/export/cancel", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    const cancelExport = activeExportCancellers.get(projectId);
    if (!cancelExport) return freshProjectBundle(projectId);
    logInfo("export.cancel_requested", { projectId });
    cancelExport();
    store.markExportCancelled(projectId);
    return freshProjectBundle(projectId);
  }));

  api.post("/projects/:projectId/edit-plan", route((request) => {
    const projectId = validateId(request.params.projectId, "Project");
    if (activeEditPlans.has(projectId)) {
      logInfo("ai.plan.duplicate_rejected", { projectId });
      throw badRequest("An edit plan is already running for this project.");
    }
    if (activeExports.has(projectId)) throw badRequest("This project is exporting. Wait for the local export to finish.");
    if (!store.getOpenAiKey()) throw badRequest("Add your OpenAI API key first.");
    return { jobId: startJob(() => runAiEditPlan(projectId)) };
  }));

  api.get("/jobs/:jobId", route((request) => {
    const state = getJobState(validateId(request.params.jobId, "Job"));
    if (!state) throw new HttpError("That job is unknown or has expired.", 404);
    return state;
  }));

  api.get("/assemblyai", route(() => assemblyAiStatus()));

  api.put("/assemblyai", route((request) => {
    const key = validateApiKey((request.body as { key?: unknown })?.key, "AssemblyAI");
    store.setAssemblyAiKey(key);
    logInfo("assemblyai.key_updated", { configured: Boolean(key) });
    return assemblyAiStatus();
  }));

  api.get("/pexels", route(() => pexelsStatus()));

  api.put("/pexels", route((request) => {
    const key = validateApiKey((request.body as { key?: unknown })?.key, "Pexels");
    store.setPexelsKey(key);
    logInfo("pexels.key_updated", { configured: Boolean(key) });
    return pexelsStatus();
  }));

  api.get("/openai", route(() => openAiStatus()));

  api.put("/openai", route(async (request) => {
    const key = validateApiKey((request.body as { key?: unknown })?.key, "OpenAI");
    if (key) {
      const { verifyOpenAiKey } = await import("./openai");
      await verifyOpenAiKey(key);
    }
    store.setOpenAiKey(key);
    logInfo("openai.key_updated", { configured: Boolean(key) });
    return openAiStatus();
  }));

  api.post("/storage/backup", route(() => {
    assertNoActiveJobs("Cannot create a backup while local jobs are running.");
    const result = store.createBackup();
    logInfo("storage.backup", result);
    return result;
  }));

  api.post("/storage/restore", route(() => {
    assertNoActiveJobs("Cannot restore a backup while local jobs are running.");
    const result = store.restoreLatestBackup();
    logInfo("storage.restore", result);
    clearAllMediaTokens();
    // Snapshots reference pre-restore rows, so the whole history is stale.
    projectHistories.clear();
    return result;
  }));

  api.post("/storage/cleanup", route(() => {
    assertNoActiveJobs("Cannot clean cache while local jobs are running.");
    const result = store.cleanupStorage();
    logInfo("storage.cleanup", result);
    return result;
  }));

  api.get("/media/:token", handleMediaRequest);

  api.use((request, response) => {
    response.status(404).json({ error: `Unknown endpoint: ${request.method} ${request.path}` });
  });

  app.use("/api", api);

  if (options.clientDir && fs.existsSync(options.clientDir)) {
    const clientDir = options.clientDir;
    app.use((_request, response, next) => {
      // The built app only ever loads its own assets and its own media routes.
      response.setHeader(
        "Content-Security-Policy",
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "media-src 'self' blob:",
          "connect-src 'self'",
          "font-src 'self' data:",
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'none'",
          "frame-ancestors 'none'"
        ].join("; ")
      );
      next();
    });
    app.use(express.static(clientDir, { index: false }));
    app.get(/.*/, (_request, response) => response.sendFile(path.join(clientDir, "index.html")));
  }

  app.use(errorHandler);

  return { app, shutdown };

  // --- helpers -------------------------------------------------------------

  function route(handler: (request: Request, response: Response) => unknown): RequestHandler {
    return (request, response, next) => {
      Promise.resolve()
        .then(() => handler(request, response))
        .then((result) => {
          if (response.headersSent) return;
          response.json(result === undefined ? null : result);
        })
        .catch(next);
    };
  }

  function errorHandler(error: unknown, _request: Request, response: Response, next: NextFunction) {
    if (response.headersSent) {
      next(error);
      return;
    }
    const status = error instanceof HttpError ? error.status : error instanceof VokkUserError ? 400 : 500;
    const message = error instanceof Error ? error.message : "Something went wrong.";
    if (status >= 500) logError("api.error", error);
    response.status(status).json({ error: message });
  }

  function freshProjectBundle(projectId: string) {
    clearActiveMediaTokens();
    return store.getProjectBundle(projectId, registerMedia);
  }

  function historyFor(projectId: string) {
    let history = projectHistories.get(projectId);
    if (!history) {
      history = { undo: [], redo: [] };
      projectHistories.set(projectId, history);
    }
    return history;
  }

  /** Stamps the bundle with the project's current undo/redo availability. */
  function attachHistory(projectId: string, bundle: AppProjectBundle | null): AppProjectBundle | null {
    if (!bundle) return bundle;
    const history = projectHistories.get(projectId);
    bundle.history = {
      canUndo: Boolean(history?.undo.length),
      canRedo: Boolean(history?.redo.length)
    };
    return bundle;
  }

  /**
   * Runs a mutation and, if it actually changed editable state, pushes the
   * pre-mutation snapshot onto the undo stack (clearing redo). No-op mutations
   * leave the history untouched.
   */
  async function mutateWithHistory(
    projectId: string,
    run: () => AppProjectBundle | null | Promise<AppProjectBundle | null>
  ): Promise<AppProjectBundle | null> {
    const before = store.captureEditSnapshot(projectId);
    const result = await run();
    if (before && result) {
      const after = store.captureEditSnapshot(projectId);
      if (after && JSON.stringify(after) !== JSON.stringify(before)) {
        const history = historyFor(projectId);
        history.undo.push(before);
        if (history.undo.length > HISTORY_LIMIT) history.undo.shift();
        history.redo = [];
      }
    }
    return attachHistory(projectId, result);
  }

  function assertAllowedImportPath(filePath: string) {
    const resolved = path.resolve(filePath);
    if (allowedImportPaths.has(resolved)) return resolved;

    const sample = store.listSampleVideos().some((video) => path.resolve(video.path) === resolved);
    if (sample) return resolved;

    throw badRequest("This video path was not uploaded through VOKK.");
  }

  function assertNoActiveProjectJob(projectId: string) {
    if (activeExports.has(projectId)) throw badRequest("This project is exporting. Wait for the local export to finish.");
    if (activeEditPlans.has(projectId)) throw badRequest("An AI edit plan is running for this project. Wait for it to finish.");
    if (activeTranscriptions.has(projectId)) throw badRequest("Captions are being generated for this project. Wait for transcription to finish.");
  }

  function assertNoActiveJobs(message: string) {
    if (activeExports.size > 0 || activeEditPlans.size > 0 || activeTranscriptions.size > 0) throw badRequest(message);
  }

  function assemblyAiStatus() {
    const key = store.getAssemblyAiKey();
    return { configured: Boolean(key), maskedKey: key ? `${key.slice(0, 4)}••••${key.slice(-4)}` : null };
  }

  function pexelsStatus() {
    const key = store.getPexelsKey();
    return { configured: Boolean(key), maskedKey: key ? `${key.slice(0, 4)}••••${key.slice(-4)}` : null };
  }

  function openAiStatus() {
    const key = store.getOpenAiKey();
    return {
      configured: Boolean(key),
      maskedKey: key ? `${key.slice(0, 4)}••••${key.slice(-4)}` : null,
      model: vokkConfig.openAiModel
    };
  }

  async function generateCaptions(projectId: string) {
    assertNoActiveProjectJob(projectId);
    const apiKey = store.getAssemblyAiKey();
    if (!apiKey) throw badRequest("Add your AssemblyAI API key first.");

    activeTranscriptions.add(projectId);
    const started = Date.now();
    logInfo("transcription.started", { projectId });
    let audio: { path: string; isTemporary: boolean } | null = null;
    try {
      audio = store.prepareTranscriptionAudio(projectId);
      const { transcribeWithAssemblyAi } = await import("./assemblyai");
      const transcript = await transcribeWithAssemblyAi({
        apiKey,
        mediaPath: audio.path,
        onStatus: (label) => logInfo("transcription.status", { projectId, label })
      });
      const result = store.applyGeneratedTranscript(projectId, transcript);
      logInfo("transcription.completed", {
        projectId,
        durationMs: Date.now() - started,
        words: transcript.words.length,
        captions: result?.captions.length ?? 0
      });
      return result ? freshProjectBundle(projectId) : null;
    } catch (error) {
      logError("transcription.failed", error, { projectId, durationMs: Date.now() - started });
      throw error;
    } finally {
      if (audio?.isTemporary) fs.rmSync(audio.path, { force: true });
      activeTranscriptions.delete(projectId);
    }
  }

  async function exportProject(projectId: string) {
    activeExports.add(projectId);
    const { makeCancelSignal } = await import("@remotion/renderer");
    const remotionCancel = makeCancelSignal();
    const abortController = new AbortController();
    activeExportCancellers.set(projectId, () => {
      remotionCancel.cancel();
      abortController.abort();
    });
    const started = Date.now();
    logInfo("export.started", { projectId });

    try {
      const result = await store.exportProject(projectId, {
        cancelSignal: remotionCancel.cancelSignal,
        abortSignal: abortController.signal
      });
      logInfo("export.completed", { projectId, durationMs: Date.now() - started, exportPath: result.exportPath });
      return { ...result, exportUrl: registerMedia(result.exportPath) };
    } catch (error) {
      if (abortController.signal.aborted) {
        store.markExportCancelled(projectId);
        logInfo("export.cancelled", { projectId, durationMs: Date.now() - started });
        throw new Error("Export cancelled.");
      }
      logError("export.failed", error, { projectId, durationMs: Date.now() - started });
      throw error;
    } finally {
      activeExportCancellers.delete(projectId);
      activeExports.delete(projectId);
    }
  }

  /** Asks OpenAI for an edit plan and records it against the project. */
  async function runAiEditPlan(projectId: string) {
    const apiKey = store.getOpenAiKey();
    if (!apiKey) throw badRequest("Add your OpenAI API key first.");
    activeEditPlans.add(projectId);
    const plan = store.createAiEditPlan(projectId);

    try {
      logInfo("ai.plan.started", { projectId, planId: plan.id, model: vokkConfig.openAiModel });
      const { generateEditPlan } = await import("./openai");
      const result = await generateEditPlan({ apiKey, context: store.getEditPlanContext(projectId) });
      const stored = store.completeAiEditPlan(plan.id, result);
      logInfo("ai.plan.completed", { projectId, planId: plan.id, actions: result.actions.length });
      return stored;
    } catch (error) {
      logError("ai.plan.failed", error, { projectId, planId: plan.id });
      return store.failAiEditPlan(plan.id, error instanceof Error ? error.message : "AI edit planning failed.");
    } finally {
      activeEditPlans.delete(projectId);
    }
  }

  function shutdown() {
    for (const cancelExport of activeExportCancellers.values()) cancelExport();
    activeExportCancellers.clear();
    clearAllMediaTokens();
    activeExports.clear();
    activeEditPlans.clear();
    activeTranscriptions.clear();
  }
}

const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "::1"];

/**
 * Host suffixes that only ever resolve inside the user's own network, so an
 * attacker cannot point one of them at this machine: mDNS names and Tailscale
 * MagicDNS names. Extra names can be added with VOKK_ALLOWED_HOSTS.
 */
const PRIVATE_HOST_SUFFIXES = [".local", ".ts.net"];

/**
 * Keeps another site from driving this API through the user's browser.
 *
 * Bound to loopback (the default), only loopback host names and the app's own
 * origins are accepted. Bound to a LAN address, the app is reachable as an IP
 * or as this machine's own name, so those are accepted too — but never an
 * arbitrary domain, which is what a DNS-rebinding attack needs.
 */
function guardLocalRequest(options: { allowedOrigins: string[]; lanMode: boolean; ports: number[] }): RequestHandler {
  const extraHosts = (process.env.VOKK_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const isAllowedHostName = (rawHostName: string) => {
    const hostName = rawHostName.toLowerCase();
    if (LOOPBACK_HOSTS.includes(hostName)) return true;
    if (!options.lanMode) return false;
    if (isIpLiteral(hostName)) return true;
    if (hostName === os.hostname().toLowerCase()) return true;
    if (extraHosts.includes(hostName)) return true;
    return PRIVATE_HOST_SUFFIXES.some((suffix) => hostName.endsWith(suffix));
  };

  const isAllowedOrigin = (origin: string) => {
    if (options.allowedOrigins.includes(origin)) return true;
    if (!options.lanMode) return false;
    try {
      const parsed = new URL(origin);
      return (
        parsed.protocol === "http:" &&
        isAllowedHostName(parsed.hostname.replace(/^\[|\]$/g, "")) &&
        options.ports.includes(Number(parsed.port || 80))
      );
    } catch {
      return false;
    }
  };

  return (request, response, next) => {
    const hostName = (request.headers.host ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
    if (!isAllowedHostName(hostName)) {
      response.status(403).json({
        error: options.lanMode
          ? "VOKK only answers to its own address."
          : "VOKK only serves loopback requests."
      });
      return;
    }

    const origin = request.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
      response.status(403).json({ error: "Rejected a cross-origin request." });
      return;
    }
    next();
  };
}

function isIpLiteral(hostName: string) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostName) || hostName.includes(":");
}

/** True when the server is bound to something other than loopback. */
export function isLanBind(host: string) {
  return !LOOPBACK_HOSTS.includes(host) && host !== "";
}

export function originsForPorts(...ports: number[]) {
  return [...new Set(ports)].flatMap((port) => [`http://localhost:${port}`, `http://127.0.0.1:${port}`]);
}

function defaultAllowedOrigins() {
  return originsForPorts(vokkConfig.devPort, vokkConfig.apiPort);
}

function imageExtensionFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith(".png")) return ".png";
    if (pathname.endsWith(".webp")) return ".webp";
  } catch {
    // Fall through to the default.
  }
  return ".jpg";
}
