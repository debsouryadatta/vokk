"use client";

import { Player } from "@remotion/player";
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Download, ExternalLink, Move, Play, RotateCcw } from "lucide-react";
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
  const playerFrameRef = useRef<HTMLDivElement>(null);
  const [isDraggingCaption, setIsDraggingCaption] = useState(false);
  const captionX = Math.round(bundle.project.caption_position_x_pct ?? 50);
  const captionY = Math.round(bundle.project.caption_position_pct ?? 55);

  function updateCaptionPositionFromPointer(event: ReactPointerEvent<HTMLButtonElement>) {
    const frame = playerFrameRef.current;
    if (!frame) return;

    const rect = frame.getBoundingClientRect();
    const captionPositionXPct = clampCaptionPosition(((event.clientX - rect.left) / rect.width) * 100, 10, 90);
    const captionPositionPct = clampCaptionPosition(((event.clientY - rect.top) / rect.height) * 100, 10, 88);
    onCaptionPositionChange({ captionPositionXPct, captionPositionPct });
  }

  function handleCaptionDragStart(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDraggingCaption(true);
    updateCaptionPositionFromPointer(event);
  }

  function handleCaptionDragMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!isDraggingCaption) return;
    event.preventDefault();
    updateCaptionPositionFromPointer(event);
  }

  function handleCaptionDragEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsDraggingCaption(false);
  }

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
              <span>{preset.aspectRatio}</span>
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
          className="icon-button caption-reset-button"
          type="button"
          aria-label="Reset caption position"
          title="Reset caption position"
          onClick={() => onCaptionPositionChange({ captionPositionXPct: 50, captionPositionPct: 55 })}
        >
          <RotateCcw size={14} />
        </button>
      </div>

      <div className="player-stage">
        <div ref={playerFrameRef} className={`player-frame aspect-${bundle.project.aspect_ratio.replace(":", "-")}`}>
          <Player
            component={VideoComposition}
            inputProps={{
              project: bundle.project,
              videoSrc: bundle.videoUrl,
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
          <button
            className={`caption-drag-handle ${isDraggingCaption ? "is-dragging" : ""}`}
            type="button"
            aria-label="Drag caption position"
            title="Drag caption position"
            style={{ left: `${captionX}%`, top: `${captionY}%` }}
            onPointerDown={handleCaptionDragStart}
            onPointerMove={handleCaptionDragMove}
            onPointerUp={handleCaptionDragEnd}
            onPointerCancel={handleCaptionDragEnd}
          >
            <Move size={14} />
          </button>
        </div>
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

function clampCaptionPosition(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
