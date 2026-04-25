"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  Bot,
  Captions,
  Check,
  Clapperboard,
  Download,
  Music2,
  Palette,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2
} from "lucide-react";
import {
  getEditedDuration,
  type Cut,
  type CaptionChunk,
  type CaptionStyle,
  type DraftRegenerateTarget,
  type ExportPresetId,
  type MusicTrack,
  type Project,
  type ProjectBundle,
  type Scene
} from "@vokk/shared";
import { AUTO_EDIT_PRESETS, EXPORT_PRESETS } from "@vokk/shared/constants";
import { formatDuration, formatTime } from "@/lib/format";
import { APP_BRAND } from "@/lib/brand";
import { exportDownloadFileName } from "@/lib/download";
import { CaptionEditor } from "./CaptionEditor";
import { CaptionStylePicker } from "./CaptionStylePicker";
import { DraftChecklist } from "./DraftChecklist";
import { RightPanel } from "./RightPanel";
import { SceneList } from "./SceneList";

type TabId = "draft" | "captions" | "scenes" | "trim" | "audio" | "brand";
type ToastTone = "info" | "success" | "error";
type EditorToast = {
  id: number;
  tone: ToastTone;
  title: string;
  message?: string;
};
type VideoAvailability = "unknown" | "checking" | "available" | "missing";

const AUTO_BROLL_REQUEST_TIMEOUT_MS = 70000;
const REGENERATE_REQUEST_TIMEOUT_MS = 90000;

const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: "draft", label: "Draft", icon: Sparkles },
  { id: "captions", label: "Captions", icon: Captions },
  { id: "scenes", label: "Scenes", icon: Clapperboard },
  { id: "trim", label: "Trim", icon: Scissors },
  { id: "audio", label: "Audio", icon: Music2 },
  { id: "brand", label: "Brand", icon: Palette }
];

function findMusicTrackByPath(tracks: MusicTrack[], path: string | null | undefined) {
  return path ? tracks.find((track) => track.local_path === path) ?? null : null;
}

function musicUrlFor(projectId: string, track: MusicTrack | null | undefined, path: string | null | undefined) {
  if (!path) return null;

  const params = new URLSearchParams();
  if (track?.id) params.set("trackId", track.id);
  params.set("v", path);
  return `/api/projects/${projectId}/media/music?${params.toString()}`;
}

export function EditorShell({ initialBundle }: { initialBundle: ProjectBundle }) {
  const [bundle, setBundle] = useState(initialBundle);
  const [activeTab, setActiveTab] = useState<TabId>("draft");
  const [previewStyleId, setPreviewStyleId] = useState<string | null>(null);
  const [savingCaptionId, setSavingCaptionId] = useState<string | null>(null);
  const [isChoosingBroll, setIsChoosingBroll] = useState(false);
  const [regeneratingTargets, setRegeneratingTargets] = useState<DraftRegenerateTarget[]>([]);
  const [trimActionId, setTrimActionId] = useState<string | null>(null);
  const [trimError, setTrimError] = useState<string | null>(null);
  const [toast, setToast] = useState<EditorToast | null>(null);
  const [downloadAfterExport, setDownloadAfterExport] = useState(false);
  const [isStartingExport, setIsStartingExport] = useState(false);
  const [videoAvailability, setVideoAvailability] = useState<VideoAvailability>(() =>
    initialBundle.videoUrl ? "unknown" : initialBundle.project.original_path ? "missing" : "unknown"
  );
  const captionPositionSaveTimer = useRef<number | null>(null);
  const musicSaveTimer = useRef<number | null>(null);
  const musicSaveRequestId = useRef(0);
  const toastTimer = useRef<number | null>(null);
  const lastDownloadedExportUrl = useRef<string | null>(null);
  const missingVideoToastKey = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/projects/${bundle.project.id}/status`, { cache: "no-store" });
    if (response.ok) {
      setBundle((await response.json()) as ProjectBundle);
    }
  }, [bundle.project.id]);

  useEffect(() => {
    if (!["uploading", "processing", "exporting"].includes(bundle.project.status)) return;
    const timer = window.setInterval(refresh, 1800);
    return () => window.clearInterval(timer);
  }, [bundle.project.status, refresh]);

  useEffect(() => {
    return () => {
      if (captionPositionSaveTimer.current) {
        window.clearTimeout(captionPositionSaveTimer.current);
      }
      if (musicSaveTimer.current) {
        window.clearTimeout(musicSaveTimer.current);
      }
      if (toastTimer.current) {
        window.clearTimeout(toastTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!downloadAfterExport || bundle.project.status !== "exported" || !bundle.exportUrl) return;
    if (lastDownloadedExportUrl.current === bundle.exportUrl) return;

    lastDownloadedExportUrl.current = bundle.exportUrl;
    setDownloadAfterExport(false);
    downloadExport(bundle.exportUrl, exportDownloadFileName(bundle.project.title));
    showToast({
      tone: "success",
      title: "Export ready",
      message: "The MP4 download has started."
    });
  }, [bundle.exportUrl, bundle.project.status, bundle.project.title, downloadAfterExport]);

  const activeStyle = useMemo(() => {
    return (
      bundle.captionStyles.find((style) => style.id === previewStyleId) ??
      bundle.captionStyles.find((style) => style.id === bundle.project.caption_style_id) ??
      bundle.captionStyles[0]
    );
  }, [bundle.captionStyles, bundle.project.caption_style_id, previewStyleId]);
  const activeExportPreset = useMemo(() => {
    return EXPORT_PRESETS.find((preset) => preset.id === bundle.project.export_preset) ?? EXPORT_PRESETS[0];
  }, [bundle.project.export_preset]);
  const activeAutoEditPreset = useMemo(() => {
    return AUTO_EDIT_PRESETS.find((preset) => preset.id === bundle.project.auto_edit_preset);
  }, [bundle.project.auto_edit_preset]);
  const shouldHaveSourceVideo =
    Boolean(bundle.project.original_path) || !["uploading", "processing"].includes(bundle.project.status);
  const sourceVideoMissing = shouldHaveSourceVideo && (!bundle.videoUrl || videoAvailability === "missing");
  const isPreparingProject = ["uploading", "processing"].includes(bundle.project.status);
  const isExporting = bundle.project.status === "exporting" || isStartingExport;
  const hasExportDownload = bundle.project.status === "exported" && Boolean(bundle.exportUrl);
  const exportProgressPct =
    isExporting && bundle.project.status === "exporting" ? clampProgressPercent(bundle.project.export_progress_pct) : 0;
  const exportProgressLeftPct = 100 - exportProgressPct;
  const exportProgressLabel =
    isExporting && bundle.project.status === "exporting"
      ? (bundle.project.export_progress_label ?? "Rendering MP4")
      : "Queued export";
  const exportButtonLabel = isPreparingProject
    ? "Preparing"
    : isExporting
      ? "Exporting"
      : hasExportDownload
        ? "Download MP4"
        : "Export";
  const exportButtonBusy = isPreparingProject || isExporting;
  const ExportButtonIcon = exportButtonBusy ? RefreshCw : Download;

  useEffect(() => {
    let cancelled = false;
    const videoUrl = bundle.videoUrl;

    if (!videoUrl) {
      setVideoAvailability(bundle.project.original_path ? "missing" : "unknown");
      return;
    }

    setVideoAvailability("checking");
    fetch(videoUrl, { method: "HEAD", cache: "no-store" })
      .then((response) => {
        if (cancelled) return;

        if (response.ok) {
          setVideoAvailability("available");
          return;
        }

        setVideoAvailability("missing");
        setBundle((current) =>
          current.project.id === bundle.project.id && current.videoUrl === videoUrl
            ? { ...current, videoUrl: null }
            : current
        );
      })
      .catch(() => {
        if (!cancelled) setVideoAvailability("missing");
      });

    return () => {
      cancelled = true;
    };
  }, [bundle.project.id, bundle.project.original_path, bundle.videoUrl]);

  useEffect(() => {
    if (!sourceVideoMissing) {
      if (videoAvailability === "available") missingVideoToastKey.current = null;
      return;
    }

    showMissingVideoToast();
  }, [bundle.project.id, bundle.project.original_path, sourceVideoMissing, videoAvailability]);

  function showToast(nextToast: Omit<EditorToast, "id">) {
    if (toastTimer.current) {
      window.clearTimeout(toastTimer.current);
    }

    setToast({ ...nextToast, id: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), 4600);
  }

  function showMissingVideoToast(options: { force?: boolean } = {}) {
    const toastKey = `${bundle.project.id}:${bundle.project.original_path ?? "missing-source-video"}`;
    if (!options.force && missingVideoToastKey.current === toastKey) return;

    missingVideoToastKey.current = toastKey;
    showToast({
      tone: "error",
      title: "Source video unavailable",
      message: "The original video file is not present in local storage, so the preview cannot load it."
    });
  }

  function handleSourceVideoError() {
    setVideoAvailability("missing");
    setBundle((current) => (current.videoUrl ? { ...current, videoUrl: null } : current));
    showMissingVideoToast();
  }

  async function saveCaption(caption: CaptionChunk, patch: { text?: string; is_visible?: boolean }) {
    setSavingCaptionId(caption.id);
    const response = await fetch(`/api/projects/${bundle.project.id}/captions/${caption.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch)
    });
    if (response.ok) {
      const { caption: updated } = (await response.json()) as { caption: CaptionChunk };
      setBundle((current) => ({
        ...current,
        captions: current.captions.map((item) => (item.id === updated.id ? updated : item))
      }));
    }
    setSavingCaptionId(null);
  }

  async function requestExport() {
    if (hasExportDownload && bundle.exportUrl) {
      lastDownloadedExportUrl.current = bundle.exportUrl;
      downloadExport(bundle.exportUrl, exportDownloadFileName(bundle.project.title));
      showToast({
        tone: "success",
        title: "Download started",
        message: "VOKK is downloading the finished MP4."
      });
      return;
    }

    if (isPreparingProject) {
      showToast({
        tone: "info",
        title: "Draft still preparing",
        message: "Export will be available as soon as processing finishes."
      });
      return;
    }

    if (isExporting) {
      setDownloadAfterExport(true);
      showToast({
        tone: "info",
        title: "Export in progress",
        message: "VOKK will download the MP4 as soon as the render finishes."
      });
      return;
    }

    if (sourceVideoMissing) {
      showMissingVideoToast({ force: true });
      return;
    }

    setIsStartingExport(true);
    try {
      const response = await fetch(`/api/projects/${bundle.project.id}/export`, { method: "POST" });
      const json = (await response.json().catch(() => ({}))) as { error?: string };

      if (response.status === 409) {
        setDownloadAfterExport(true);
        setBundle((current) => ({
          ...current,
          exportUrl: null,
          project: {
            ...current.project,
            status: "exporting",
            export_progress_pct: 0,
            export_progress_label: "Queued export"
          }
        }));
        showToast({
          tone: "info",
          title: "Export in progress",
          message: json.error ?? "VOKK is already rendering this MP4. It will download when ready."
        });
        await refresh();
        return;
      }

      if (!response.ok) {
        showToast({
          tone: "error",
          title: "Export could not start",
          message: json.error ?? "Check that the worker is running, then try again."
        });
        return;
      }

      lastDownloadedExportUrl.current = null;
      setDownloadAfterExport(true);
      setBundle((current) => ({
        ...current,
        exportUrl: null,
        project: {
          ...current.project,
          status: "exporting",
          export_progress_pct: 0,
          export_progress_label: "Queued export"
        }
      }));
      showToast({
        tone: "info",
        title: "Export started",
        message: "The MP4 will download automatically when the render finishes."
      });
      await refresh();
    } catch {
      showToast({
        tone: "error",
        title: "Export could not start",
        message: "The request failed before VOKK could queue the render."
      });
    } finally {
      setIsStartingExport(false);
    }
  }

  async function autoChooseBroll() {
    setIsChoosingBroll(true);
    try {
      const response = await fetchWithTimeout(
        `/api/projects/${bundle.project.id}/broll/auto`,
        { method: "POST" },
        AUTO_BROLL_REQUEST_TIMEOUT_MS
      );
      if (response.ok) {
        const { scenes } = (await response.json()) as { scenes: Scene[] };
        setBundle((current) => ({ ...current, scenes: attachBrollUrls(current.project.id, scenes), exportUrl: null }));
        setActiveTab("scenes");
        showToast({
          tone: "success",
          title: "B-roll refreshed",
          message: "The preview and review score have been updated."
        });
      } else {
        const json = (await response.json().catch(() => ({}))) as { error?: string };
        showToast({
          tone: "error",
          title: "B-roll could not regenerate",
          message: json.error ?? "Check the stock asset setup and try again."
        });
        await refresh();
      }
    } catch (error) {
      showToast({
        tone: "error",
        title: "B-roll is taking too long",
        message: isAbortError(error)
          ? "The request timed out, so the loading state was cleared. Try again or choose B-roll manually."
          : "The request failed before VOKK could update the draft."
      });
      await refresh();
    } finally {
      setIsChoosingBroll(false);
    }
  }

  async function regenerateDraftLayers(targets: DraftRegenerateTarget[]) {
    if (targets.length === 0) return;
    setRegeneratingTargets(targets);
    try {
      const response = await fetchWithTimeout(
        `/api/projects/${bundle.project.id}/regenerate`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ targets })
        },
        REGENERATE_REQUEST_TIMEOUT_MS
      );

      if (response.ok) {
        const json = (await response.json()) as { bundle: ProjectBundle | null };
        if (json.bundle) {
          setBundle(json.bundle);
          showToast({
            tone: "success",
            title: "Review updated",
            message: "The selected fixes were regenerated in the preview."
          });
        } else {
          showToast({
            tone: "error",
            title: "Review could not update",
            message: "The server finished but did not return an updated draft."
          });
          await refresh();
        }
      } else {
        const json = (await response.json().catch(() => ({}))) as { error?: string };
        showToast({
          tone: "error",
          title: "Regeneration failed",
          message: json.error ?? "This review item cannot be regenerated for the current draft."
        });
        await refresh();
      }
    } catch (error) {
      showToast({
        tone: "error",
        title: "Regeneration is taking too long",
        message: isAbortError(error)
          ? "The request timed out, so the loading state was cleared. Any completed changes were refreshed."
          : "The request failed before VOKK could update the draft."
      });
      await refresh();
    } finally {
      setRegeneratingTargets([]);
    }
  }

  async function selectCaptionStyle(styleId: string) {
    setPreviewStyleId(styleId);
    const response = await fetch(`/api/projects/${bundle.project.id}/settings`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ captionStyleId: styleId })
    });

    if (response.ok) {
      const { project } = (await response.json()) as { project: Project };
      setBundle((current) => ({ ...current, project }));
      setPreviewStyleId(null);
    }
  }

  async function selectExportPreset(exportPresetId: ExportPresetId) {
    const response = await fetch(`/api/projects/${bundle.project.id}/settings`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ exportPresetId })
    });

    if (response.ok) {
      const { project } = (await response.json()) as { project: Project };
      setBundle((current) => ({ ...current, project, exportUrl: null }));
    }
  }

  async function updateSceneEffects(sceneId: string, patch: Partial<Pick<Scene, "visual_filter" | "transition_in">>) {
    setBundle((current) => ({
      ...current,
      scenes: current.scenes.map((scene) => (scene.id === sceneId ? { ...scene, ...patch } : scene))
    }));

    const response = await fetch(`/api/projects/${bundle.project.id}/scenes/${sceneId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch)
    });

    if (response.ok) {
      const { scenes } = (await response.json()) as { scenes: Scene[] };
      setBundle((current) => ({ ...current, scenes: attachBrollUrls(current.project.id, scenes) }));
    } else {
      await refresh();
    }
  }

  async function applySceneFilterToAll(visualFilter: Scene["visual_filter"]) {
    if (bundle.scenes.length === 0) return;

    setBundle((current) => ({
      ...current,
      exportUrl: null,
      scenes: current.scenes.map((scene) => ({ ...scene, visual_filter: visualFilter }))
    }));

    await Promise.all(
      bundle.scenes.map((scene) =>
        fetch(`/api/projects/${bundle.project.id}/scenes/${scene.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ visual_filter: visualFilter })
        })
      )
    );

    await refresh();
  }

  async function updateSceneBroll(sceneId: string, patch: Partial<Scene>) {
    const response = await fetch(`/api/projects/${bundle.project.id}/scenes/${sceneId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch)
    });

    if (response.ok) {
      const { scenes } = (await response.json()) as { scenes: Scene[] };
      setBundle((current) => ({ ...current, scenes: attachBrollUrls(current.project.id, scenes), exportUrl: null }));
    } else {
      await refresh();
    }
  }

  function updateCaptionPosition(patch: { captionPositionXPct?: number; captionPositionPct?: number }) {
    const nextPatch = {
      captionPositionXPct: patch.captionPositionXPct ?? bundle.project.caption_position_x_pct,
      captionPositionPct: patch.captionPositionPct ?? bundle.project.caption_position_pct
    };

    setBundle((current) => {
      const project = {
        ...current.project,
        caption_position_x_pct: nextPatch.captionPositionXPct,
        caption_position_pct: nextPatch.captionPositionPct
      };
      return { ...current, project };
    });

    if (captionPositionSaveTimer.current) {
      window.clearTimeout(captionPositionSaveTimer.current);
    }

    captionPositionSaveTimer.current = window.setTimeout(async () => {
      const response = await fetch(`/api/projects/${bundle.project.id}/settings`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(nextPatch)
      });

      if (response.ok) {
        const { project } = (await response.json()) as { project: Project };
        setBundle((current) => ({ ...current, project }));
      }
    }, 220);
  }

  function updateMusicSettings(
    patch: { bgMusicTrackId?: string | null; bgMusicVolume?: number },
    options: { debounce?: boolean } = {}
  ) {
    const selectedTrack =
      typeof patch.bgMusicTrackId === "string"
        ? bundle.musicTracks.find((track) => track.id === patch.bgMusicTrackId) ?? null
        : undefined;
    const currentTrack = findMusicTrackByPath(bundle.musicTracks, bundle.project.bg_music_path);
    const activeTrack = selectedTrack === undefined ? currentTrack : selectedTrack;
    const nextVolume = patch.bgMusicVolume ?? bundle.project.bg_music_volume;
    const nextMusicPath =
      patch.bgMusicTrackId === undefined
        ? bundle.project.bg_music_path
        : selectedTrack?.local_path ?? null;
    const bgMusicUrl = musicUrlFor(bundle.project.id, activeTrack, nextMusicPath);

    setBundle((current) => ({
      ...current,
      bgMusicUrl,
      exportUrl: null,
      project: {
        ...current.project,
        bg_music_path: nextMusicPath,
        bg_music_volume: nextVolume
      }
    }));

    const requestId = (musicSaveRequestId.current += 1);
    const save = async () => {
      const response = await fetch(`/api/projects/${bundle.project.id}/settings`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch)
      });

      if (response.ok) {
        const { project } = (await response.json()) as { project: Project };
        if (requestId !== musicSaveRequestId.current) return;
        setBundle((current) => ({
          ...current,
          project,
          bgMusicUrl: musicUrlFor(
            project.id,
            findMusicTrackByPath(current.musicTracks, project.bg_music_path),
            project.bg_music_path
          ),
          exportUrl: null
        }));
      }
    };

    if (musicSaveTimer.current) {
      window.clearTimeout(musicSaveTimer.current);
    }

    if (options.debounce) {
      musicSaveTimer.current = window.setTimeout(save, 220);
    } else {
      void save();
    }
  }

  async function updateCutsRequest(
    method: "POST" | "PATCH" | "DELETE",
    body: Record<string, unknown>,
    actionId: string
  ) {
    setTrimActionId(actionId);
    setTrimError(null);

    try {
      const response = await fetch(`/api/projects/${bundle.project.id}/cuts`, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      const json = (await response.json()) as { cuts?: Cut[]; project?: Project | null; error?: string };

      if (!response.ok || !json.cuts) {
        setTrimError(json.error ?? "Could not update the cut.");
        return false;
      }

      setBundle((current) => ({
        ...current,
        cuts: json.cuts ?? current.cuts,
        project: json.project ?? current.project,
        exportUrl: null
      }));
      return true;
    } catch {
      setTrimError("Could not update the cut.");
      return false;
    } finally {
      setTrimActionId(null);
    }
  }

  function createCutRange(startTime: number, endTime: number, actionId: string) {
    return updateCutsRequest("POST", { startTime, endTime }, actionId);
  }

  function setCutApplied(cutId: string, isApplied: boolean) {
    return updateCutsRequest("PATCH", { cutId, isApplied }, `${isApplied ? "apply" : "restore"}-${cutId}`);
  }

  function removeCut(cutId: string) {
    return updateCutsRequest("DELETE", { cutId }, `delete-${cutId}`);
  }

  return (
    <main className="editor-shell">
      <header className="editor-topbar">
        <div className="topbar-project">
          <Link href="/" className="text-link">
            {APP_BRAND.name}
          </Link>
          <div>
            <strong>{bundle.project.title}</strong>
            <span className={`status-dot status-${bundle.project.status}`}>{bundle.project.status}</span>
          </div>
        </div>

        <div className="topbar-actions">
          <button className="tool-button" type="button" onClick={autoChooseBroll} disabled={isChoosingBroll || bundle.scenes.length === 0}>
            <Bot size={16} />
            {isChoosingBroll ? "Choosing B-roll" : "Auto B-roll"}
          </button>
          <span className="topbar-select">{activeAutoEditPreset?.name ?? bundle.project.auto_edit_preset.replaceAll("_", " ")}</span>
          <span className="topbar-select">
            {activeExportPreset.width}x{activeExportPreset.height}
          </span>
          {isExporting ? (
            <div
              className="export-progress-status"
              role="status"
              aria-live="polite"
              aria-label={`Export ${exportProgressPct}% done, ${exportProgressLeftPct}% left`}
            >
              <div className="export-progress-copy">
                <strong>{exportProgressLabel}</strong>
                <span>
                  {exportProgressPct}% done · {exportProgressLeftPct}% left
                </span>
              </div>
              <div className="export-progress-track" aria-hidden="true">
                <span style={{ width: `${exportProgressPct}%` }} />
              </div>
            </div>
          ) : null}
          <button
            className="primary-action compact"
            type="button"
            onClick={requestExport}
            disabled={exportButtonBusy}
            aria-busy={isExporting}
          >
            <ExportButtonIcon className={exportButtonBusy ? "spin" : ""} size={16} />
            {exportButtonLabel}
          </button>
        </div>
      </header>

      {toast ? (
        <div className={`editor-toast is-${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"} aria-live="polite">
          <strong>{toast.title}</strong>
          {toast.message ? <span>{toast.message}</span> : null}
        </div>
      ) : null}

      <section className="editor-main">
        <aside className="left-panel">
          <nav className="tab-strip" aria-label="Editor sections">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  className={activeTab === tab.id ? "is-active" : ""}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={16} />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="panel-scroll">
            {activeTab === "draft" ? (
              <DraftChecklist
                bundle={bundle}
                regeneratingTargets={regeneratingTargets}
                onRegenerate={regenerateDraftLayers}
              />
            ) : null}
            {activeTab === "captions" ? (
              <>
                <CaptionStylePicker
                  styles={bundle.captionStyles}
                  selectedId={activeStyle?.id}
                  onSelect={selectCaptionStyle}
                />
                <CaptionEditor
                  captions={bundle.captions}
                  savingCaptionId={savingCaptionId}
                  onSaveCaption={saveCaption}
                />
              </>
            ) : null}
            {activeTab === "scenes" ? (
              <SceneList
                projectId={bundle.project.id}
                scenes={bundle.scenes}
                onScenesChange={(scenes) =>
                  setBundle((current) => ({ ...current, scenes: attachBrollUrls(current.project.id, scenes), exportUrl: null }))
                }
                onUpdateSceneEffects={updateSceneEffects}
                onUpdateSceneBroll={updateSceneBroll}
                onApplyFilterToAll={applySceneFilterToAll}
                onAutoBroll={autoChooseBroll}
                onShowToast={showToast}
              />
            ) : null}
            {activeTab === "trim" ? (
              <TrimPanel
                bundle={bundle}
                actionId={trimActionId}
                error={trimError}
                onCreateCut={createCutRange}
                onSetCutApplied={setCutApplied}
                onDeleteCut={removeCut}
              />
            ) : null}
            {activeTab === "audio" ? <AudioPanel bundle={bundle} onMusicChange={updateMusicSettings} /> : null}
            {activeTab === "brand" ? <BrandPanel activeStyle={activeStyle} /> : null}
          </div>
        </aside>

        <RightPanel
          bundle={bundle}
          captionStyle={activeStyle}
          sourceVideoMissing={sourceVideoMissing}
          onSourceVideoError={handleSourceVideoError}
          onCheckSourceVideo={refresh}
          onExportPresetChange={selectExportPreset}
          onCaptionPositionChange={updateCaptionPosition}
        />
      </section>

    </main>
  );
}

function attachBrollUrls(projectId: string, scenes: Scene[]) {
  return scenes.map((scene) => ({
    ...scene,
    broll_asset_url: scene.broll_asset_path
      ? `/api/projects/${projectId}/media/broll?sceneId=${encodeURIComponent(scene.id)}&v=${encodeURIComponent(scene.broll_asset_path)}`
      : null
  }));
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timeout);
  }
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function clampProgressPercent(value: number | null | undefined) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(100, Math.max(0, Math.round(number)));
}

function downloadExport(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function TrimPanel({
  bundle,
  actionId,
  error,
  onCreateCut,
  onSetCutApplied,
  onDeleteCut
}: {
  bundle: ProjectBundle;
  actionId: string | null;
  error: string | null;
  onCreateCut: (startTime: number, endTime: number, actionId: string) => Promise<boolean>;
  onSetCutApplied: (cutId: string, isApplied: boolean) => Promise<boolean>;
  onDeleteCut: (cutId: string) => Promise<boolean>;
}) {
  const duration = bundle.project.duration_seconds ?? 0;
  const editedDuration = getEditedDuration(duration, bundle.cuts);
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(duration);
  const trimTrackRef = useRef<HTMLDivElement | null>(null);
  const appliedCuts = bundle.cuts.filter((cut) => cut.is_applied);
  const isBusy = Boolean(actionId);
  const clampedStartTime = clampTrimInput(startTime, duration);
  const clampedEndTime = clampTrimInput(endTime, duration);
  const selectedDuration = Math.max(0, clampedEndTime - clampedStartTime);
  const startPct = duration ? (clampedStartTime / duration) * 100 : 0;
  const endPct = duration ? (clampedEndTime / duration) * 100 : 0;
  const canDeleteRange = duration > 0 && selectedDuration >= 0.05 && selectedDuration < duration - 0.05;
  const canTrimStart = duration > 0 && clampedStartTime >= 0.05;
  const canTrimEnd = duration > 0 && duration - clampedEndTime >= 0.05;

  useEffect(() => {
    setStartTime((current) => clampTrimInput(current, duration));
    setEndTime((current) => {
      if (current <= 0) return duration;
      return clampTrimInput(current, duration);
    });
  }, [duration]);

  async function addCut(action: string, start: number, end: number) {
    await onCreateCut(roundTrimTime(start), roundTrimTime(end), action);
  }

  function startTrimDrag(handle: "start" | "end", event: React.PointerEvent<HTMLElement>) {
    if (duration <= 0) return;
    event.preventDefault();
    event.stopPropagation();

    const fixedBoundary = handle === "start" ? clampedEndTime : clampedStartTime;
    const updateFromClientX = (clientX: number) => {
      const nextTime = roundTrimTime(timeFromClientX(clientX, trimTrackRef.current, duration));
      if (handle === "start") {
        setStartTime(clampTrimInput(Math.min(nextTime, fixedBoundary - 0.05), duration));
      } else {
        setEndTime(clampTrimInput(Math.max(nextTime, fixedBoundary + 0.05), duration));
      }
    };

    updateFromClientX(event.clientX);

    const onPointerMove = (moveEvent: PointerEvent) => updateFromClientX(moveEvent.clientX);
    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  function nudgeTrimHandle(handle: "start" | "end", event: React.KeyboardEvent<HTMLButtonElement>) {
    const step = event.shiftKey ? 1 : 0.1;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

    event.preventDefault();
    const direction = event.key === "ArrowLeft" ? -1 : 1;
    if (handle === "start") {
      setStartTime((current) =>
        clampTrimInput(Math.min(clampTrimInput(current + direction * step, duration), clampedEndTime - 0.05), duration)
      );
    } else {
      setEndTime((current) =>
        clampTrimInput(Math.max(clampTrimInput(current + direction * step, duration), clampedStartTime + 0.05), duration)
      );
    }
  }

  return (
    <>
      <section className="tool-section">
        <div className="section-heading">
          <h2>Manual trim</h2>
          <span>{formatDuration(editedDuration)}</span>
        </div>

        <div className="trim-editor">
          <div className="trim-readout">
            <div>
              <span>Selection</span>
              <strong>
                {formatTime(clampedStartTime)} - {formatTime(clampedEndTime)}
              </strong>
            </div>
            <span>{formatDuration(selectedDuration)}</span>
          </div>

          <div
            className="trim-timeline"
            ref={trimTrackRef}
            style={trimTimelineStyle(startPct, endPct)}
            onPointerDown={(event) => {
              const time = timeFromClientX(event.clientX, trimTrackRef.current, duration);
              startTrimDrag(Math.abs(time - clampedStartTime) <= Math.abs(time - clampedEndTime) ? "start" : "end", event);
            }}
          >
            {bundle.waveformUrl ? <img src={bundle.waveformUrl} alt="" draggable={false} /> : <div className="trim-waveform-placeholder" />}
            <div className="trim-dim trim-dim-left" />
            <div className="trim-dim trim-dim-right" />
            <div className="trim-window" />
            {bundle.cuts.map((cut) => (
              <i
                className={`trim-cut-band ${cut.is_applied ? "is-applied" : ""}`}
                key={cut.id}
                style={trimCutBandStyle(cut, duration)}
              />
            ))}
            <button
              className="trim-handle trim-handle-start"
              type="button"
              aria-label="Move trim start"
              title="Start"
              onPointerDown={(event) => startTrimDrag("start", event)}
              onKeyDown={(event) => nudgeTrimHandle("start", event)}
            >
              <span />
            </button>
            <button
              className="trim-handle trim-handle-end"
              type="button"
              aria-label="Move trim end"
              title="End"
              onPointerDown={(event) => startTrimDrag("end", event)}
              onKeyDown={(event) => nudgeTrimHandle("end", event)}
            >
              <span />
            </button>
          </div>

          <div className="trim-time-strip">
            <span>{formatTime(0)}</span>
            <span>{formatTime(duration)}</span>
          </div>

          <div className="trim-actions">
            <button
              className="tool-button"
              type="button"
              disabled={!canTrimStart || isBusy}
              onClick={() => addCut("trim-start", 0, clampedStartTime)}
            >
              <Scissors size={14} />
              Trim start
            </button>
            <button
              className="tool-button trim-scissor-button"
              type="button"
              disabled={!canDeleteRange || isBusy}
              onClick={() => addCut("delete-range", clampedStartTime, clampedEndTime)}
            >
              <Scissors size={15} />
              Cut selection
            </button>
            <button
              className="tool-button"
              type="button"
              disabled={!canTrimEnd || isBusy}
              onClick={() => addCut("trim-end", clampedEndTime, duration)}
            >
              <Scissors size={14} />
              Trim end
            </button>
          </div>

          <div className="trim-stats">
            <span>{formatDuration(duration)} source</span>
            <span>{appliedCuts.length} applied</span>
          </div>
        </div>

        {error ? <p className="form-error">{error}</p> : null}
      </section>

      <section className="tool-section">
        <div className="section-heading">
          <h2>Cuts</h2>
          <span>{bundle.cuts.length}</span>
        </div>
        {bundle.cuts.length === 0 ? (
          <p className="muted-copy">No cut ranges yet.</p>
        ) : (
          <div className="cut-list">
            {bundle.cuts.map((cut) => {
              const applyActionId = `${cut.is_applied ? "restore" : "apply"}-${cut.id}`;
              const deleteActionId = `delete-${cut.id}`;
              return (
                <div className={`cut-row ${cut.is_applied ? "is-applied" : ""}`} key={cut.id}>
                  <div className="cut-copy">
                    <span>{cut.reason.replaceAll("_", " ")}</span>
                    <strong>
                      {formatTime(cut.start_time)} - {formatTime(cut.end_time)}
                    </strong>
                    <small>{formatDuration(cut.end_time - cut.start_time)} · {cut.is_applied ? "applied" : "suggested"}</small>
                  </div>
                  <div className="cut-row-actions">
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={cut.is_applied ? "Restore cut range" : "Apply cut range"}
                      title={cut.is_applied ? "Restore" : "Apply"}
                      disabled={isBusy}
                      onClick={() => onSetCutApplied(cut.id, !cut.is_applied)}
                    >
                      {actionId === applyActionId ? (
                        <span className="mini-loader" />
                      ) : cut.is_applied ? (
                        <RotateCcw size={15} />
                      ) : (
                        <Check size={15} />
                      )}
                    </button>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label="Delete cut"
                      title="Delete"
                      disabled={isBusy}
                      onClick={() => onDeleteCut(cut.id)}
                    >
                      {actionId === deleteActionId ? <span className="mini-loader" /> : <Trash2 size={15} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

function clampTrimInput(value: number, duration: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), Math.max(0, duration));
}

function roundTrimTime(value: number) {
  return Math.round(value * 100) / 100;
}

function timeFromClientX(clientX: number, element: HTMLElement | null, duration: number) {
  if (!element || duration <= 0) return 0;
  const rect = element.getBoundingClientRect();
  const pct = rect.width ? (clientX - rect.left) / rect.width : 0;
  return clampTrimInput(pct * duration, duration);
}

function trimTimelineStyle(startPct: number, endPct: number): CSSProperties {
  return {
    "--trim-start": `${startPct}%`,
    "--trim-end": `${endPct}%`,
    "--trim-width": `${Math.max(0, endPct - startPct)}%`
  } as CSSProperties;
}

function trimCutBandStyle(cut: Cut, duration: number): CSSProperties {
  return {
    left: duration ? `${(cut.start_time / duration) * 100}%` : "0%",
    width: duration ? `${Math.max(((cut.end_time - cut.start_time) / duration) * 100, 1)}%` : "0%"
  };
}

function AudioPanel({
  bundle,
  onMusicChange
}: {
  bundle: ProjectBundle;
  onMusicChange: (
    patch: { bgMusicTrackId?: string | null; bgMusicVolume?: number },
    options?: { debounce?: boolean }
  ) => void;
}) {
  const selectedTrack = bundle.musicTracks.find((track) => track.local_path === bundle.project.bg_music_path) ?? null;
  const volumePct = Math.round((bundle.project.bg_music_volume ?? 0.12) * 100);
  const selectedTrackDescription = selectedTrack
    ? (selectedTrack.description ?? `${selectedTrack.category.replaceAll("-", " ")} - ${selectedTrack.artist}`)
    : "Choose a local music track for preview and export.";

  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Background music</h2>
        <span>{selectedTrack ? "active" : `${bundle.musicTracks.length} tracks`}</span>
      </div>

      <div className="active-music">
        <div>
          <strong>{selectedTrack?.title ?? "No track selected"}</strong>
          <span>{selectedTrackDescription}</span>
        </div>
        <label className="volume-control">
          <span>Volume {volumePct}%</span>
          <input
            type="range"
            min="0"
            max="60"
            value={volumePct}
            disabled={!selectedTrack}
            onChange={(event) =>
              onMusicChange({ bgMusicVolume: Number(event.target.value) / 100 }, { debounce: true })
            }
          />
        </label>
        {selectedTrack ? (
          <button className="tool-button" type="button" onClick={() => onMusicChange({ bgMusicTrackId: null })}>
            Remove music
          </button>
        ) : null}
      </div>

      <div className="music-list">
        {bundle.musicTracks.map((track) => (
          <button
            className={`music-row ${selectedTrack?.id === track.id ? "is-selected" : ""}`}
            key={track.id}
            type="button"
            onClick={() =>
              onMusicChange({
                bgMusicTrackId: track.id,
                bgMusicVolume: bundle.project.bg_music_volume || 0.12
              })
            }
          >
            <strong>{track.title}</strong>
            <span>
              {track.category.replaceAll("-", " ")} - {track.artist}
            </span>
            {track.description ? <small>{track.description}</small> : null}
            <small>
              {track.duration_seconds ? formatDuration(track.duration_seconds) : "local"} ·{" "}
              {selectedTrack?.id === track.id ? "Selected" : "Use track"}
            </small>
          </button>
        ))}
      </div>
    </section>
  );
}

function BrandPanel({ activeStyle }: { activeStyle?: CaptionStyle }) {
  const defaults = [
    "Caption look",
    "B-roll coverage",
    "Canvas preset",
    "Music bed"
  ];

  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Brand autopilot</h2>
        <span>saved locally</span>
      </div>
      <div className="brand-swatch-row">
        <i style={{ background: activeStyle?.color_main }} />
        <i style={{ background: activeStyle?.color_highlight }} />
        <i style={{ background: activeStyle?.color_shadow }} />
      </div>
      <div className="brand-default-grid">
        {defaults.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
      <p className="muted-copy">VOKK applies your default look first, then leaves every caption, B-roll, trim, music cue, and export setting editable.</p>
    </section>
  );
}
