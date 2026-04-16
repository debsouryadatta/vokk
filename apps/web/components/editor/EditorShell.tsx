"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Captions, Clapperboard, Music2, Palette, Scissors, Sparkles } from "lucide-react";
import type { CaptionChunk, CaptionStyle, ExportPresetId, Project, ProjectBundle } from "@vokk/shared";
import { EXPORT_PRESETS } from "@vokk/shared/constants";
import { CaptionEditor } from "./CaptionEditor";
import { CaptionStylePicker } from "./CaptionStylePicker";
import { DraftChecklist } from "./DraftChecklist";
import { RightPanel } from "./RightPanel";
import { SceneList } from "./SceneList";
import { Timeline } from "./Timeline";

type TabId = "draft" | "captions" | "scenes" | "trim" | "audio" | "brand";

const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: "draft", label: "Draft", icon: Sparkles },
  { id: "captions", label: "Captions", icon: Captions },
  { id: "scenes", label: "Scenes", icon: Clapperboard },
  { id: "trim", label: "Trim", icon: Scissors },
  { id: "audio", label: "Audio", icon: Music2 },
  { id: "brand", label: "Brand", icon: Palette }
];

export function EditorShell({ initialBundle }: { initialBundle: ProjectBundle }) {
  const [bundle, setBundle] = useState(initialBundle);
  const [activeTab, setActiveTab] = useState<TabId>("draft");
  const [previewStyleId, setPreviewStyleId] = useState<string | null>(null);
  const [savingCaptionId, setSavingCaptionId] = useState<string | null>(null);
  const captionPositionSaveTimer = useRef<number | null>(null);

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

  return (
    <main className="editor-shell">
      <header className="editor-topbar">
        <div className="topbar-project">
          <Link href="/" className="text-link">
            VOKK
          </Link>
          <div>
            <strong>{bundle.project.title}</strong>
            <span className={`status-dot status-${bundle.project.status}`}>{bundle.project.status}</span>
          </div>
        </div>

        <div className="topbar-actions">
          <button className="tool-button" type="button" disabled>
            <Bot size={16} />
            Auto Edit
          </button>
          <span className="topbar-select">{bundle.project.auto_edit_preset.replaceAll("_", " ")}</span>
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
            {activeTab === "scenes" ? <SceneList scenes={bundle.scenes} /> : null}
            {activeTab === "trim" ? <TrimPanel bundle={bundle} /> : null}
            {activeTab === "audio" ? <AudioPanel bundle={bundle} /> : null}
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

      <Timeline bundle={bundle} />
    </main>
  );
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

function AudioPanel({ bundle }: { bundle: ProjectBundle }) {
  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Local music</h2>
        <span>{bundle.musicTracks.length}</span>
      </div>
      <div className="music-list">
        {bundle.musicTracks.slice(0, 10).map((track) => (
          <div className="music-row" key={track.id}>
            <strong>{track.title}</strong>
            <span>
              {track.category.replaceAll("-", " ")} - {track.artist}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function BrandPanel({ activeStyle }: { activeStyle?: CaptionStyle }) {
  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Brand defaults</h2>
        <span>local</span>
      </div>
      <div className="brand-swatch-row">
        <i style={{ background: activeStyle?.color_main }} />
        <i style={{ background: activeStyle?.color_highlight }} />
        <i style={{ background: activeStyle?.color_shadow }} />
      </div>
      <p className="muted-copy">
        Default font, caption style, export preset, and safe areas are stored in the local brand kit.
      </p>
    </section>
  );
}
