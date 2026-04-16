"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Captions, Clapperboard, Music2, Palette, Scissors, Sparkles } from "lucide-react";
import type { CaptionChunk, CaptionStyle, ExportPresetId, MusicTrack, Project, ProjectBundle, Scene } from "@vokk/shared";
import { AUTO_EDIT_PRESETS, EXPORT_PRESETS } from "@vokk/shared/constants";
import { formatDuration } from "@/lib/format";
import { APP_BRAND } from "@/lib/brand";
import { CaptionEditor } from "./CaptionEditor";
import { CaptionStylePicker } from "./CaptionStylePicker";
import { DraftChecklist } from "./DraftChecklist";
import { RightPanel } from "./RightPanel";
import { SceneList } from "./SceneList";

type TabId = "draft" | "captions" | "scenes" | "trim" | "audio" | "brand";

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
  const captionPositionSaveTimer = useRef<number | null>(null);
  const musicSaveTimer = useRef<number | null>(null);
  const musicSaveRequestId = useRef(0);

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
    };
  }, []);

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
    await fetch(`/api/projects/${bundle.project.id}/export`, { method: "POST" });
    await refresh();
  }

  async function autoChooseBroll() {
    setIsChoosingBroll(true);
    try {
      const response = await fetch(`/api/projects/${bundle.project.id}/broll/auto`, { method: "POST" });
      if (response.ok) {
        const { scenes } = (await response.json()) as { scenes: Scene[] };
        setBundle((current) => ({ ...current, scenes: attachBrollUrls(current.project.id, scenes), exportUrl: null }));
        setActiveTab("scenes");
      } else {
        await refresh();
      }
    } finally {
      setIsChoosingBroll(false);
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
          <button className="primary-action compact" type="button" onClick={requestExport}>
            Export
          </button>
        </div>
      </header>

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
            {activeTab === "draft" ? <DraftChecklist bundle={bundle} /> : null}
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
              />
            ) : null}
            {activeTab === "trim" ? <TrimPanel bundle={bundle} /> : null}
            {activeTab === "audio" ? <AudioPanel bundle={bundle} onMusicChange={updateMusicSettings} /> : null}
            {activeTab === "brand" ? <BrandPanel activeStyle={activeStyle} /> : null}
          </div>
        </aside>

        <RightPanel
          bundle={bundle}
          captionStyle={activeStyle}
          onExport={requestExport}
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

function TrimPanel({ bundle }: { bundle: ProjectBundle }) {
  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Suggested cuts</h2>
        <span>{bundle.cuts.length}</span>
      </div>
      {bundle.cuts.length === 0 ? (
        <p className="muted-copy">Silence and bad-take suggestions will appear after processing.</p>
      ) : (
        <div className="cut-list">
          {bundle.cuts.map((cut) => (
            <div className="cut-row" key={cut.id}>
              <span>{cut.reason.replaceAll("_", " ")}</span>
              <strong>
                {cut.start_time.toFixed(2)} - {cut.end_time.toFixed(2)}
              </strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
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
