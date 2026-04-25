import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Bot, ImageIcon, Search, SlidersHorizontal, Trash2, Upload, VideoIcon, WandSparkles } from "lucide-react";
import { getBoundaryTransition } from "@vokk/shared";
import type { Scene, StockAsset } from "@vokk/shared";
import { SCENE_TRANSITIONS, SCENE_VISUAL_FILTERS } from "@vokk/shared/constants";
import { formatTime } from "@/lib/format";

type SceneEffectsPatch = Partial<Pick<Scene, "visual_filter" | "transition_in">>;
type PickerTab = "ai" | "video" | "image";
type SceneToast = { tone: "info" | "success" | "error"; title: string; message?: string };
const TRANSITION_CHOICES = SCENE_TRANSITIONS.filter((transition) => transition.id !== "fade" && transition.id !== "slide");
const BROLL_DURATION_TOLERANCE_SECONDS = 0.05;

export function SceneList({
  projectId,
  scenes,
  onScenesChange,
  onUpdateSceneBroll,
  onUpdateSceneEffects,
  onApplyFilterToAll,
  onAutoBroll,
  onShowToast
}: {
  projectId: string;
  scenes: Scene[];
  onScenesChange: (scenes: Scene[]) => void;
  onUpdateSceneBroll: (sceneId: string, patch: Partial<Scene>) => void;
  onUpdateSceneEffects: (sceneId: string, patch: SceneEffectsPatch) => void;
  onApplyFilterToAll: (visualFilter: Scene["visual_filter"]) => Promise<void>;
  onAutoBroll: () => Promise<void>;
  onShowToast: (toast: SceneToast) => void;
}) {
  const [openSceneId, setOpenSceneId] = useState<string | null>(scenes[0]?.id ?? null);
  const [isAutoPicking, setIsAutoPicking] = useState(false);
  const [applyingFilter, setApplyingFilter] = useState<Scene["visual_filter"] | null>(null);
  const brollCount = scenes.filter((scene) => scene.broll_asset_path).length;
  const recommendedCount = scenes.filter((scene) => scene.needs_broll).length;

  async function runAutoBroll() {
    setIsAutoPicking(true);
    await onAutoBroll();
    setIsAutoPicking(false);
  }

  async function applyFilterToAll(visualFilter: Scene["visual_filter"]) {
    setApplyingFilter(visualFilter);
    try {
      await onApplyFilterToAll(visualFilter);
    } finally {
      setApplyingFilter(null);
    }
  }

  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Scenes</h2>
        <div className="section-actions">
          <span>
            {brollCount}/{scenes.length} B-roll · {recommendedCount} smart picks
          </span>
          <button className="tool-button" type="button" onClick={runAutoBroll} disabled={isAutoPicking || scenes.length === 0}>
            <Bot size={14} />
            {isAutoPicking ? "Choosing" : "Auto B-roll"}
          </button>
        </div>
      </div>
      <div className="scene-list">
        {scenes.map((scene, index) => {
          const boundaryTransition = getBoundaryTransition(scenes, index);
          const isOpen = openSceneId === scene.id;

          return (
            <article className={`scene-row ${scene.needs_broll ? "is-recommended" : ""}`} key={scene.id}>
              <button
                className={`scene-thumb ${scene.broll_asset_path ? "has-broll" : ""}`}
                type="button"
                onClick={() => setOpenSceneId(isOpen ? null : scene.id)}
                title={scene.broll_asset_path ? "Change B-roll" : "Add B-roll"}
              >
                {scene.broll_asset_url && scene.broll_asset_type === "image" ? (
                  <img src={scene.broll_asset_url} alt="" />
                ) : scene.broll_asset_url && scene.broll_asset_type === "video" ? (
                  <video src={scene.broll_asset_url} muted playsInline />
                ) : (
                  String(scene.scene_index + 1).padStart(2, "0")
                )}
              </button>
              <div>
                <strong>{scene.summary}</strong>
                <span>
                  {formatTime(scene.start_time)} - {formatTime(scene.end_time)}
                </span>
                <div className="scene-plan-row">
                  <small className={scene.needs_broll ? "scene-chip is-on" : "scene-chip"}>
                    {scene.needs_broll ? intentLabel(scene.broll_intent) : "Talking head"}
                  </small>
                  <small>{brollWindowLabel(scene)}</small>
                </div>
                <small>{scene.broll_search_query || "No B-roll query yet"}</small>
                <div className="scene-broll-row">
                  <button className="tool-button" type="button" onClick={() => setOpenSceneId(isOpen ? null : scene.id)}>
                    {scene.broll_asset_type === "image" ? <ImageIcon size={14} /> : <VideoIcon size={14} />}
                    {scene.broll_asset_path ? "Change B-roll" : "Find B-roll"}
                  </button>
                  {scene.broll_asset_path ? (
                    <button
                      className="icon-button"
                      type="button"
                      onClick={() =>
                        onUpdateSceneBroll(scene.id, {
                          broll_asset_path: null,
                          broll_asset_type: "none",
                          needs_broll: false
                        })
                      }
                      title="Remove B-roll"
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </div>
                <div className="scene-effect-row">
                  <EffectChoiceGroup
                    label="Filter"
                    options={SCENE_VISUAL_FILTERS}
                    value={scene.visual_filter}
                    isApplyingToAll={applyingFilter === scene.visual_filter}
                    onApplyToAll={(value) => applyFilterToAll(value as Scene["visual_filter"])}
                    onChange={(value) =>
                      onUpdateSceneEffects(scene.id, {
                        visual_filter: value as Scene["visual_filter"]
                      })
                    }
                  />

                  <EffectChoiceGroup
                    label="Transition"
                    options={TRANSITION_CHOICES}
                    value={boundaryTransition}
                    disabled={scene.scene_index === 0}
                    onChange={(value) =>
                      onUpdateSceneEffects(scene.id, {
                        transition_in: value as Scene["transition_in"]
                      })
                    }
                  />
                </div>
                {isOpen ? (
                  <AssetPicker
                    projectId={projectId}
                    scene={scene}
                    onScenesChange={onScenesChange}
                    onUpdateSceneBroll={onUpdateSceneBroll}
                    onAutoBroll={runAutoBroll}
                    onShowToast={onShowToast}
                  />
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function AssetPicker({
  projectId,
  scene,
  onScenesChange,
  onUpdateSceneBroll,
  onAutoBroll,
  onShowToast
}: {
  projectId: string;
  scene: Scene;
  onScenesChange: (scenes: Scene[]) => void;
  onUpdateSceneBroll: (sceneId: string, patch: Partial<Scene>) => void;
  onAutoBroll: () => Promise<void>;
  onShowToast: (toast: SceneToast) => void;
}) {
  const initialTab: PickerTab = scene.broll_asset_type === "image" ? "image" : "ai";
  const [tab, setTab] = useState<PickerTab>(initialTab);
  const [query, setQuery] = useState(scene.broll_search_query ?? "");
  const [orientation, setOrientation] = useState<"portrait" | "landscape" | "square">("portrait");
  const [assets, setAssets] = useState<StockAsset[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isApplying, setIsApplying] = useState<string | null>(null);
  const assetType = tab === "image" ? "image" : "video";

  useEffect(() => {
    setQuery(scene.broll_search_query ?? "");
  }, [scene.id, scene.broll_search_query]);

  async function searchAssets(nextType = assetType) {
    setIsSearching(true);
    const params = new URLSearchParams({ q: query, type: nextType, orientation });
    const response = await fetch(`/api/projects/${projectId}/assets/search?${params.toString()}`, { cache: "no-store" });
    if (response.ok) {
      const json = (await response.json()) as { assets: StockAsset[] };
      setAssets(json.assets);
    }
    setIsSearching(false);
    onUpdateSceneBroll(scene.id, { broll_search_query: query });
  }

  async function applyAsset(asset: StockAsset) {
    if (assetIsTooShortForScene(asset, scene)) {
      onShowToast({
        tone: "error",
        title: "B-roll is too short",
        message: shortBrollMessage(scene, asset.duration_seconds)
      });
      return;
    }

    setIsApplying(asset.id);
    try {
      const response = await fetch(`/api/projects/${projectId}/assets/apply`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sceneId: scene.id, asset })
      });
      if (response.ok) {
        const json = (await response.json()) as { scenes: Scene[] };
        onScenesChange(json.scenes);
      } else {
        const json = (await response.json().catch(() => ({}))) as { error?: string };
        onShowToast({
          tone: "error",
          title: "B-roll was not added",
          message: json.error ?? "Choose a video that covers the full scene."
        });
      }
    } finally {
      setIsApplying(null);
    }
  }

  async function uploadAsset(file: File | null) {
    if (!file || tab === "ai") return;
    if (assetType === "video") {
      const duration = await readVideoDuration(file);
      if (duration !== null && !videoDurationCoversScene(duration, scene)) {
        onShowToast({
          tone: "error",
          title: "B-roll is too short",
          message: shortBrollMessage(scene, duration)
        });
        return;
      }
    }

    const formData = new FormData();
    formData.set("sceneId", scene.id);
    formData.set("type", assetType);
    formData.set("file", file);
    const response = await fetch(`/api/projects/${projectId}/assets/upload`, {
      method: "POST",
      body: formData
    });
    if (response.ok) {
      const json = (await response.json()) as { scenes: Scene[] };
      onScenesChange(json.scenes);
    } else {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      onShowToast({
        tone: "error",
        title: "B-roll was not added",
        message: json.error ?? "Choose a video that covers the full scene."
      });
    }
  }

  return (
    <div className="asset-picker">
      <div className="asset-top-tabs">
        <button className={tab === "ai" ? "is-selected" : ""} type="button" onClick={() => setTab("ai")}>
          <Bot size={14} />
          Edit plan
        </button>
        <button className={tab === "video" ? "is-selected" : ""} type="button" onClick={() => setTab("video")}>
          <VideoIcon size={14} />
          B-rolls
        </button>
        <button className={tab === "image" ? "is-selected" : ""} type="button" onClick={() => setTab("image")}>
          <ImageIcon size={14} />
          Images
        </button>
      </div>

      {tab === "ai" ? (
        <div className="ai-plan-panel">
          <div>
            <strong>{scene.needs_broll ? intentLabel(scene.broll_intent) : "Keep camera"}</strong>
            <span>{scene.broll_reason ?? "The current plan keeps this segment simple."}</span>
          </div>
          <button className="tool-button" type="button" onClick={onAutoBroll}>
            <Bot size={14} />
            Rebuild picks
          </button>
        </div>
      ) : (
        <>
          <div className="asset-filter-row">
            <div className="asset-search-row">
              <label>
                <Search size={14} />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Pexels..." />
              </label>
              <button className="tool-button" type="button" disabled={!query.trim() || isSearching} onClick={() => searchAssets()}>
                {isSearching ? "Searching" : "Search"}
              </button>
            </div>
            <div className="orientation-pills" aria-label="Asset orientation">
              {(["portrait", "landscape", "square"] as const).map((value) => (
                <button
                  key={value}
                  className={orientation === value ? "is-selected" : ""}
                  type="button"
                  onClick={() => setOrientation(value)}
                >
                  {value === "portrait" ? "9:16" : value === "landscape" ? "16:9" : "1:1"}
                </button>
              ))}
            </div>
          </div>

          <label className="asset-upload">
            <Upload size={15} />
            <span>{assetType === "video" ? "Upload my video" : "Upload my image"}</span>
            <input
              type="file"
              accept={assetType === "video" ? "video/mp4,video/quicktime,video/webm" : "image/png,image/jpeg,image/webp,image/gif"}
              onChange={(event) => uploadAsset(event.target.files?.[0] ?? null)}
            />
          </label>

          <div className="asset-grid">
            {assets.map((asset) => (
              <button key={asset.id} type="button" onClick={() => applyAsset(asset)} disabled={isApplying === asset.id}>
                {asset.thumbnail_url ? <img src={asset.thumbnail_url} alt="" /> : <span>{asset.type}</span>}
                <small>{asset.duration_seconds ? `${asset.duration_seconds}s` : "image"}</small>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="broll-controls">
        <div className="control-heading">
          <SlidersHorizontal size={14} />
          <strong>B-roll controls</strong>
        </div>
        <div className="full-frame-note">
          Full scene {formatTime(scene.start_time)} - {formatTime(scene.end_time)}
        </div>
        <div className="mini-segmented">
          {(["none", "in", "out", "ken_burns"] as const).map((zoom) => (
            <button
              key={zoom}
              className={scene.broll_zoom === zoom ? "is-selected" : ""}
              type="button"
              onClick={() => onUpdateSceneBroll(scene.id, { broll_zoom: zoom })}
            >
              {zoom.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function EffectChoiceGroup({
  label,
  options,
  value,
  disabled,
  isApplyingToAll,
  onApplyToAll,
  onChange
}: {
  label: string;
  options: Array<{ id: string; name: string; description: string; accentColor: string }>;
  value: string;
  disabled?: boolean;
  isApplyingToAll?: boolean;
  onApplyToAll?: (value: string) => void;
  onChange: (value: string) => void;
}) {
  return (
    <div className="effect-choice-group">
      <div className="effect-choice-header">
        <span>{label}</span>
        {onApplyToAll ? (
          <button className="mini-apply-all" type="button" onClick={() => onApplyToAll(value)} disabled={disabled || isApplyingToAll}>
            <WandSparkles size={12} />
            {isApplyingToAll ? "Applying" : "Apply all"}
          </button>
        ) : null}
      </div>
      <div className="effect-choice-grid">
        {options.map((option) => (
          <button
            key={option.id}
            className={value === option.id ? "is-selected" : ""}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.id)}
            style={effectSelectStyle(option.accentColor)}
            title={option.description}
          >
            <i />
            {option.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function brollWindowLabel(scene: Scene) {
  if (!scene.needs_broll && !scene.broll_asset_path) return "No B-roll";
  return `${formatTime(scene.start_time)} - ${formatTime(scene.end_time)}`;
}

function intentLabel(intent: Scene["broll_intent"]) {
  if (intent === "example") return "Example";
  if (intent === "proof") return "Proof";
  if (intent === "visual_break") return "Visual break";
  if (intent === "context") return "Context";
  return "B-roll";
}

function effectSelectStyle(color: string): CSSProperties {
  return { "--effect-color": color } as CSSProperties;
}

function assetIsTooShortForScene(asset: StockAsset, scene: Scene) {
  if (asset.type !== "video" || asset.duration_seconds === null) return false;
  return !videoDurationCoversScene(asset.duration_seconds, scene);
}

function videoDurationCoversScene(durationSeconds: number, scene: Scene) {
  return Number.isFinite(durationSeconds) && durationSeconds + BROLL_DURATION_TOLERANCE_SECONDS >= sceneDuration(scene);
}

function shortBrollMessage(scene: Scene, durationSeconds?: number | null) {
  const duration = Number(durationSeconds);
  const requiredDuration = sceneDuration(scene);
  if (Number.isFinite(duration)) {
    return `This B-roll is ${duration.toFixed(1)}s, but the scene is ${requiredDuration.toFixed(1)}s. Choose a video that covers the full scene.`;
  }

  return `Choose a video that covers the full ${requiredDuration.toFixed(1)}s scene.`;
}

function sceneDuration(scene: Scene) {
  return Math.max(0, scene.end_time - scene.start_time);
}

function readVideoDuration(file: File) {
  return new Promise<number | null>((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");

    const cleanup = () => {
      video.removeAttribute("src");
      URL.revokeObjectURL(url);
    };

    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      cleanup();
      resolve(duration);
    };
    video.onerror = () => {
      cleanup();
      resolve(null);
    };
    video.src = url;
  });
}
