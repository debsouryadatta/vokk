"use client";

import { Scissors, StepBack, StepForward, ZoomIn } from "lucide-react";
import type { ProjectBundle } from "@vokk/shared";
import { formatDuration } from "@/lib/format";

export function Timeline({ bundle }: { bundle: ProjectBundle }) {
  const duration = bundle.project.duration_seconds ?? 0;
  const markers = Array.from({ length: Math.min(Math.ceil(duration / 5) + 1, 24) }, (_, index) => index * 5);

  return (
    <footer className="timeline">
      <div className="timeline-rail">
        <div className="timeline-info">
          <strong>Waveform</strong>
          <span>
            {formatDuration(duration)} · {bundle.cuts.length} suggested cuts
          </span>
        </div>
        <div className="timeline-tools">
          <button className="icon-button" type="button" aria-label="Undo trim edit" disabled title="Trim editing is coming soon">
            <StepBack size={16} />
          </button>
          <button className="icon-button" type="button" aria-label="Cut at playhead" disabled title="Trim editing is coming soon">
            <Scissors size={16} />
          </button>
          <button className="icon-button" type="button" aria-label="Redo trim edit" disabled title="Trim editing is coming soon">
            <StepForward size={16} />
          </button>
          <label className="zoom-control" title="Timeline zoom is coming soon">
            <ZoomIn size={15} />
            <input type="range" min="1" max="6" defaultValue="1" disabled />
          </label>
        </div>
      </div>

      <div className="waveform">
        {bundle.waveformUrl ? <img src={bundle.waveformUrl} alt="" /> : <div className="waveform-placeholder" />}
        <div className="time-markers">
          {markers.map((marker) => (
            <span key={marker} style={{ left: duration ? `${(marker / duration) * 100}%` : "0%" }}>
              {formatDuration(marker)}
            </span>
          ))}
        </div>
        {bundle.cuts.map((cut) => (
          <i
            className="cut-marker"
            key={cut.id}
            style={{
              left: duration ? `${(cut.start_time / duration) * 100}%` : "0%",
              width: duration ? `${Math.max(((cut.end_time - cut.start_time) / duration) * 100, 0.8)}%` : "0%"
            }}
          />
        ))}
      </div>
    </footer>
  );
}
