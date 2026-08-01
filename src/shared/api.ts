import type { AutoEditPresetId, ExportPresetId, Project, ProjectBundle, StockAsset } from "../core";

export type AppSettings = {
  vokkHome: string;
  logPath: string;
  exportsPath: string;
};

export type StorageStats = {
  vokkHome: string;
  totalBytes: number;
  projectCount: number;
  exportCount: number;
  backupCount: number;
  latestBackupPath: string | null;
  dbBytes: number;
};

export type CleanupResult = {
  bytesFreed: number;
};

export type BackupResult = {
  backupPath: string;
  bytes: number;
};

export type RestoreBackupResult = {
  backupPath: string;
  safetyBackupPath: string;
  bytes: number;
};

export type SampleVideo = {
  id: string;
  name: string;
  path: string;
  sizeBytes: number;
};

export type LocalExportItem = {
  id: string;
  name: string;
  path: string;
  sizeBytes: number;
  createdAt: string;
  projectId: string | null;
  projectTitle: string | null;
};

export type AppState = {
  settings: AppSettings;
  storage: StorageStats;
  projects: Project[];
  sampleVideos: SampleVideo[];
  exports: LocalExportItem[];
};

/** A file the browser uploaded, parked in the local staging directory. */
export type UploadResult = {
  path: string;
  name: string;
  sizeBytes: number;
};

export type CreateProjectInput = {
  title?: string;
  sourcePath?: string;
  autoEditPreset: AutoEditPresetId;
  exportPreset: ExportPresetId;
};

export type UpdateProjectInput = {
  title?: string;
  bgMusicPath?: string | null;
  bgMusicVolume?: number;
  captionFontSize?: number;
  captionPositionPct?: number;
  captionStyleId?: string;
};

export type UpdateCaptionInput = {
  text?: string;
  startTime?: number;
  endTime?: number;
  isVisible?: boolean;
};

export type CreateCaptionInput = {
  text: string;
  startTime?: number;
  endTime?: number;
  afterCaptionId?: string | null;
};

export type CreateCutInput = {
  startTime: number;
  endTime: number;
  transcriptExcerpt?: string;
  reason?: "manual" | "silence";
};

export type UpdateCutInput = {
  startTime?: number;
  endTime?: number;
  transcriptExcerpt?: string | null;
  isApplied?: boolean;
};

export type ImportTranscriptInput = {
  text: string;
};

export type StockSearchInput = {
  query: string;
  type: "video" | "image";
};

export type BrollRangeInput = {
  startTime: number;
  endTime: number;
};

export type ApplyStockBrollInput = BrollRangeInput & {
  asset: StockAsset;
  query?: string | null;
};

export type AddLocalBrollInput = BrollRangeInput & {
  /** Path returned by the upload endpoint. */
  uploadPath: string;
};

export type AssemblyAiStatus = {
  configured: boolean;
  maskedKey: string | null;
};

export type PexelsStatus = {
  configured: boolean;
  maskedKey: string | null;
};

export type ExportResult = {
  project: Project;
  exportPath: string;
  /** Same-origin URL the browser can stream or download the render from. */
  exportUrl: string | null;
};

export type OpenAiStatus = {
  configured: boolean;
  maskedKey: string | null;
  model: string;
};

export type AiEditPlan = {
  id: string;
  projectId: string;
  status: "running" | "ready" | "error";
  summary: string | null;
  actions: string[];
  rawText: string | null;
  error: string | null;
  createdAt: string;
};

export type EditHistoryInfo = {
  canUndo: boolean;
  canRedo: boolean;
};

export type AppProjectBundle = ProjectBundle & {
  editPlan: AiEditPlan | null;
  /** Undo/redo availability for the project, maintained by the API server. */
  history?: EditHistoryInfo;
};

/** Long-running work (export, transcription, AI planning) runs as a polled job. */
export type JobState<T> =
  | { status: "running"; progress: number | null; result?: undefined; error?: undefined }
  | { status: "done"; progress: number | null; result: T; error?: undefined }
  | { status: "error"; progress: number | null; result?: undefined; error: string };

/**
 * The surface the React app talks to. Every method maps to one HTTP call
 * against the local Express server (except {@link VokkApi.copyText}, which the
 * browser handles itself).
 */
export type VokkApi = {
  getState(): Promise<AppState>;
  uploadVideo(file: File, onProgress?: (fraction: number) => void): Promise<UploadResult>;
  uploadBrollAsset(file: File, onProgress?: (fraction: number) => void): Promise<UploadResult>;
  createProject(input: CreateProjectInput): Promise<Project>;
  getProjectBundle(projectId: string): Promise<AppProjectBundle | null>;
  updateProject(projectId: string, input: UpdateProjectInput): Promise<AppProjectBundle | null>;
  updateCaption(projectId: string, captionId: string, input: UpdateCaptionInput): Promise<AppProjectBundle | null>;
  createCaption(projectId: string, input: CreateCaptionInput): Promise<AppProjectBundle | null>;
  deleteCaption(projectId: string, captionId: string): Promise<AppProjectBundle | null>;
  mergeCaptionWithNext(projectId: string, captionId: string): Promise<AppProjectBundle | null>;
  generateCaptions(projectId: string): Promise<AppProjectBundle | null>;
  getAssemblyAiStatus(): Promise<AssemblyAiStatus>;
  setAssemblyAiKey(key: string | null): Promise<AssemblyAiStatus>;
  copyText(text: string): Promise<boolean>;
  createCut(projectId: string, input: CreateCutInput): Promise<AppProjectBundle | null>;
  createCuts(projectId: string, inputs: CreateCutInput[]): Promise<AppProjectBundle | null>;
  updateCut(projectId: string, cutId: string, input: UpdateCutInput): Promise<AppProjectBundle | null>;
  deleteCut(projectId: string, cutId: string): Promise<AppProjectBundle | null>;
  undo(projectId: string): Promise<AppProjectBundle | null>;
  redo(projectId: string): Promise<AppProjectBundle | null>;
  getPexelsStatus(): Promise<PexelsStatus>;
  setPexelsKey(key: string | null): Promise<PexelsStatus>;
  searchStockAssets(projectId: string, input: StockSearchInput): Promise<StockAsset[]>;
  applyStockBroll(projectId: string, input: ApplyStockBrollInput): Promise<AppProjectBundle | null>;
  addLocalBroll(projectId: string, input: AddLocalBrollInput): Promise<AppProjectBundle | null>;
  removeBroll(projectId: string, brollId: string): Promise<AppProjectBundle | null>;
  importTranscript(projectId: string, input: ImportTranscriptInput): Promise<AppProjectBundle | null>;
  deleteProject(projectId: string): Promise<boolean>;
  exportProject(projectId: string): Promise<ExportResult>;
  cancelExport(projectId: string): Promise<AppProjectBundle | null>;
  getOpenAiStatus(): Promise<OpenAiStatus>;
  setOpenAiKey(key: string | null): Promise<OpenAiStatus>;
  runAiEditPlan(projectId: string): Promise<AiEditPlan>;
  createBackup(): Promise<BackupResult>;
  restoreLatestBackup(): Promise<RestoreBackupResult>;
  cleanupStorage(): Promise<CleanupResult>;
};
