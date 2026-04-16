"use client";

import { Player } from "@remotion/player";
import { Download, ExternalLink, Play, RotateCcw } from "lucide-react";
import type { CaptionStyle, ExportPresetId, ProjectBundle } from "@vokk/shared";
import { DEFAULT_FPS, EXPORT_PRESETS } from "@vokk/shared/constants";
import { formatDuration } from "@/lib/format";
import { VideoComposition } from "@/components/remotion/VideoComposition";

export function RightPanel({
  bundle,
  captionStyle,
  onExport,
  onExportPresetChange,
  onCaptionPositionChange
}: {
  bundle: ProjectBundle;
  captionStyle?: CaptionStyle;
  onExport: () => void;
  onExportPresetChange: (presetId: ExportPresetId) => void;
  onCaptionPositionChange: (patch: { captionPositionXPct: number; captionPositionPct: number }) => void;
}) {
  const selectedPreset = EXPORT_PRESETS.find((preset) => preset.id === bundle.project.export_preset) ?? EXPORT_PRESETS[0];
  const durationInFrames = Math.max(1, Math.ceil((bundle.project.duration_seconds || 12) * DEFAULT_FPS));
  const style = captionStyle ?? bundle.captionStyles[0];
  const captionX = Math.round(bundle.project.caption_position_x_pct ?? 50);
  const captionY = Math.round(bundle.project.caption_position_pct ?? 55);

  return (
    <section className="right-panel">
      <div className="preview-header">
        <div>
          <h2>Preview</h2>
          <span>{formatDuration(bundle.project.duration_seconds)}</span>
        </div>
        <div className="preview-actions">
          {bundle.exportUrl ? (
            <a className="tool-button" href={bundle.exportUrl}>
              <ExternalLink size={16} />
              Final MP4
            </a>
          ) : null}
          <button className="tool-button" type="button" onClick={onExport}>
            <Download size={16} />
            Render
          </button>
        </div>
      </div>

      <div className="preview-workspace">
        <div className="player-stage">
          <div className={`player-frame aspect-${bundle.project.aspect_ratio.replace(":", "-")}`}>
            <Player
              component={VideoComposition}
              inputProps={{
                project: bundle.project,
                videoSrc: bundle.videoUrl,
                musicSrc: bundle.bgMusicUrl,
                captions: bundle.captions,
                captionStyle: style,
                overlays: bundle.overlays,
                scenes: bundle.scenes,
                zooms: bundle.zooms
              }}
              durationInFrames={durationInFrames}
              fps={DEFAULT_FPS}
              compositionWidth={selectedPreset.width}
              compositionHeight={selectedPreset.height}
              controls
              style={{ width: "100%", height: "100%" }}
            />
            <div className="safe-guide safe-guide-top" />
            <div className="safe-guide safe-guide-bottom" />
          </div>
        </div>

        <aside className="preview-inspector" aria-label="Preview settings">
          <div className="canvas-strip">
            <div className="canvas-summary">
              <span className={`canvas-ratio-icon ratio-${selectedPreset.aspectRatio.replace(":", "-")}`} />
              <div>
                <strong>{selectedPreset.name}</strong>
                <span>
                  {selectedPreset.width}x{selectedPreset.height} · {selectedPreset.aspectRatio}
                </span>
              </div>
            </div>
            <div className="canvas-options" aria-label="Canvas size">
              {EXPORT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  className={selectedPreset.id === preset.id ? "is-selected" : ""}
                  type="button"
                  onClick={() => onExportPresetChange(preset.id)}
                >
                  <span className={`canvas-ratio-icon ratio-${preset.aspectRatio.replace(":", "-")}`} />
                  <span className="canvas-option-copy">
                    <strong>{preset.name}</strong>
                    <small>
                      {preset.width}x{preset.height} · {preset.aspectRatio}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="caption-position-strip">
            <div className="caption-position-summary">
              <strong>Caption position</strong>
              <span>
                X {captionX}% · Y {captionY}%
              </span>
            </div>
            <label>
              <span>X</span>
              <input
                type="range"
                min="10"
                max="90"
                value={captionX}
                onChange={(event) =>
                  onCaptionPositionChange({
                    captionPositionXPct: Number(event.target.value),
                    captionPositionPct: captionY
                  })
                }
              />
            </label>
            <label>
              <span>Y</span>
              <input
                type="range"
                min="10"
                max="88"
                value={captionY}
                onChange={(event) =>
                  onCaptionPositionChange({
                    captionPositionXPct: captionX,
                    captionPositionPct: Number(event.target.value)
                  })
                }
              />
            </label>
            <button
              className="tool-button caption-reset-button"
              type="button"
              onClick={() => onCaptionPositionChange({ captionPositionXPct: 50, captionPositionPct: 55 })}
            >
              <RotateCcw size={14} />
              Reset
            </button>
          </div>
        </aside>
      </div>

      <div className="preview-footer">
        <span>
          <Play size={14} />
          {bundle.project.aspect_ratio}
        </span>
        <span>
          {selectedPreset.width}x{selectedPreset.height}
        </span>
        <span>{bundle.scenes.length} scenes</span>
      </div>
    </section>
  );
}
