import type {
  AddLocalBrollInput,
  AiEditPlan,
  ApplyStockBrollInput,
  AppProjectBundle,
  AppState,
  AssemblyAiStatus,
  BackupResult,
  CleanupResult,
  CreateCaptionInput,
  CreateCutInput,
  CreateProjectInput,
  ExportResult,
  ImportTranscriptInput,
  JobState,
  OpenAiStatus,
  PexelsStatus,
  RestoreBackupResult,
  StockSearchInput,
  UpdateCaptionInput,
  UpdateCutInput,
  UpdateProjectInput,
  UploadResult,
  VokkApi
} from "../../../shared/api";
import type { Project, StockAsset } from "../../../core";

/**
 * The single client for VOKK's local API. Every editor action funnels through
 * here, so the UI never builds a URL or handles a raw Response itself.
 *
 * Requests are same-origin: in development Vite proxies `/api` to the Express
 * server, and in production Express serves the built app next to the API.
 */

const API_BASE = "/api";
const JOB_POLL_MS = 700;

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: init.body === undefined ? init.headers : { "content-type": "application/json", ...(init.headers ?? {}) }
    });
  } catch {
    throw new ApiError("Cannot reach the VOKK server. Is `npm run dev` still running?", 0);
  }

  const payload = await readJson(response);
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && typeof (payload as { error?: unknown }).error === "string"
        ? (payload as { error: string }).error
        : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function post<T>(path: string, body?: unknown) {
  return request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
}

function patch<T>(path: string, body: unknown) {
  return request<T>(path, { method: "PATCH", body: JSON.stringify(body) });
}

function put<T>(path: string, body: unknown) {
  return request<T>(path, { method: "PUT", body: JSON.stringify(body) });
}

function remove<T>(path: string) {
  return request<T>(path, { method: "DELETE" });
}

/** Streams a file to the server with progress, since fetch cannot report it. */
function upload(kind: "video" | "broll", file: File, onProgress?: (fraction: number) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/uploads?kind=${kind}`);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.setRequestHeader("x-vokk-filename", encodeURIComponent(file.name).replace(/%20/g, " "));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(xhr.responseText || "null");
      } catch {
        payload = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve(payload as UploadResult);
        return;
      }
      const message =
        payload && typeof payload === "object" && typeof (payload as { error?: unknown }).error === "string"
          ? (payload as { error: string }).error
          : `Upload failed (${xhr.status}).`;
      reject(new ApiError(message, xhr.status));
    };
    xhr.onerror = () => reject(new ApiError("The upload could not reach the VOKK server.", 0));
    xhr.send(file);
  });
}

/** Starts a background job and resolves once the server reports it finished. */
async function runJob<T>(path: string, body?: unknown): Promise<T> {
  const { jobId } = await post<{ jobId: string }>(path, body);
  for (;;) {
    await sleep(JOB_POLL_MS);
    const state = await request<JobState<T>>(`/jobs/${jobId}`);
    if (state.status === "done") return state.result;
    if (state.status === "error") throw new ApiError(state.error, 500);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const vokk: VokkApi = {
  getState: () => request<AppState>("/state"),
  uploadVideo: (file, onProgress) => upload("video", file, onProgress),
  uploadBrollAsset: (file, onProgress) => upload("broll", file, onProgress),
  createProject: (input: CreateProjectInput) => post<Project>("/projects", input),
  getProjectBundle: (projectId: string) => request<AppProjectBundle | null>(`/projects/${projectId}`),
  updateProject: (projectId: string, input: UpdateProjectInput) =>
    patch<AppProjectBundle | null>(`/projects/${projectId}`, input),
  updateCaption: (projectId: string, captionId: string, input: UpdateCaptionInput) =>
    patch<AppProjectBundle | null>(`/projects/${projectId}/captions/${captionId}`, input),
  createCaption: (projectId: string, input: CreateCaptionInput) =>
    post<AppProjectBundle | null>(`/projects/${projectId}/captions`, input),
  deleteCaption: (projectId: string, captionId: string) =>
    remove<AppProjectBundle | null>(`/projects/${projectId}/captions/${captionId}`),
  mergeCaptionWithNext: (projectId: string, captionId: string) =>
    post<AppProjectBundle | null>(`/projects/${projectId}/captions/${captionId}/merge-next`),
  generateCaptions: (projectId: string) => runJob<AppProjectBundle | null>(`/projects/${projectId}/captions/generate`),
  getAssemblyAiStatus: () => request<AssemblyAiStatus>("/assemblyai"),
  setAssemblyAiKey: (key: string | null) => put<AssemblyAiStatus>("/assemblyai", { key }),
  copyText: async (text: string) => {
    // Over plain HTTP from another machine the page is not a secure context, so
    // the async clipboard API is missing — fall back to the legacy path.
    if (window.isSecureContext && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.append(textarea);
    textarea.select();
    try {
      if (!document.execCommand("copy")) throw new Error("The browser refused the copy.");
      return true;
    } finally {
      textarea.remove();
    }
  },
  createCut: (projectId: string, input: CreateCutInput) =>
    post<AppProjectBundle | null>(`/projects/${projectId}/cuts`, input),
  createCuts: (projectId: string, inputs: CreateCutInput[]) =>
    post<AppProjectBundle | null>(`/projects/${projectId}/cuts/batch`, inputs),
  updateCut: (projectId: string, cutId: string, input: UpdateCutInput) =>
    patch<AppProjectBundle | null>(`/projects/${projectId}/cuts/${cutId}`, input),
  deleteCut: (projectId: string, cutId: string) =>
    remove<AppProjectBundle | null>(`/projects/${projectId}/cuts/${cutId}`),
  undo: (projectId: string) => post<AppProjectBundle | null>(`/projects/${projectId}/undo`),
  redo: (projectId: string) => post<AppProjectBundle | null>(`/projects/${projectId}/redo`),
  getPexelsStatus: () => request<PexelsStatus>("/pexels"),
  setPexelsKey: (key: string | null) => put<PexelsStatus>("/pexels", { key }),
  searchStockAssets: (projectId: string, input: StockSearchInput) =>
    post<StockAsset[]>(`/projects/${projectId}/stock/search`, input),
  applyStockBroll: (projectId: string, input: ApplyStockBrollInput) =>
    post<AppProjectBundle | null>(`/projects/${projectId}/brolls/stock`, input),
  addLocalBroll: (projectId: string, input: AddLocalBrollInput) =>
    post<AppProjectBundle | null>(`/projects/${projectId}/brolls/local`, input),
  removeBroll: (projectId: string, brollId: string) =>
    remove<AppProjectBundle | null>(`/projects/${projectId}/brolls/${brollId}`),
  importTranscript: (projectId: string, input: ImportTranscriptInput) =>
    post<AppProjectBundle | null>(`/projects/${projectId}/transcript`, input),
  deleteProject: (projectId: string) => remove<boolean>(`/projects/${projectId}`),
  exportProject: (projectId: string) => runJob<ExportResult>(`/projects/${projectId}/export`),
  cancelExport: (projectId: string) => post<AppProjectBundle | null>(`/projects/${projectId}/export/cancel`),
  getOpenAiStatus: () => request<OpenAiStatus>("/openai"),
  setOpenAiKey: (key: string | null) => put<OpenAiStatus>("/openai", { key }),
  runAiEditPlan: (projectId: string) => runJob<AiEditPlan>(`/projects/${projectId}/edit-plan`),
  createBackup: () => post<BackupResult>("/storage/backup"),
  restoreLatestBackup: () => post<RestoreBackupResult>("/storage/restore"),
  cleanupStorage: () => post<CleanupResult>("/storage/cleanup")
};

/** Opens the browser's file picker and resolves with the chosen file. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    // Chromium fires no event on cancel, so the element cleans itself up on focus.
    const finish = (file: File | null) => {
      input.remove();
      resolve(file);
    };
    input.addEventListener("change", () => finish(input.files?.[0] ?? null));
    window.addEventListener(
      "focus",
      () => window.setTimeout(() => (input.isConnected && !input.files?.length ? finish(null) : undefined), 400),
      { once: true }
    );
    document.body.append(input);
    input.click();
  });
}

export const VIDEO_ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm";
export const BROLL_ACCEPT =
  "video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/gif,image/webp,.mp4,.mov,.webm,.m4v,.jpg,.jpeg,.png,.gif,.webp";
