"use client";

import { Scissors, StepBack, StepForward, ZoomIn } from "lucide-react";
import type { CSSProperties } from "react";
import { getEditedDuration } from "@vokk/shared";
import type { ProjectBundle, SceneTransition } from "@vokk/shared";
import { SCENE_TRANSITIONS, SCENE_VISUAL_FILTERS } from "@vokk/shared/constants";
import { formatDuration, formatTime } from "@/lib/format";

export function Timeline({ bundle }: { bundle: ProjectBundle }) {
  const duration = bundle.project.duration_seconds ?? 0;
  const editedDuration = getEditedDuration(duration, bundle.cuts);
  const markers = Array.from({ length: Math.min(Math.ceil(duration / 5) + 1, 24) }, (_, index) => index * 5);
  const sceneTransitions = bundle.scenes
    .map((scene, index) => ({ scene, transition: getBoundaryTransition(bundle.scenes, index) }))
    .filter(({ scene, transition }) => scene.scene_index > 0 && transition !== "cut");

  return (
    <footer className="timeline">
      <div className="timeline-rail">
        <div className="timeline-info">
          <strong>Edit map</strong>
          <span>
            {formatDuration(editedDuration)} export · {bundle.scenes.length} scenes · {sceneTransitions.length} transitions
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
        <div className="scene-segment-layer" aria-label="AI scene, filter, and transition map">
          {bundle.scenes.map((scene) => {
            const filter = SCENE_VISUAL_FILTERS.find((item) => item.id === scene.visual_filter) ?? SCENE_VISUAL_FILTERS[0];
            return (
              <span
                className="scene-segment"
                key={scene.id}
                style={timelineSegmentStyle({
                  left: duration ? (scene.start_time / duration) * 100 : 0,
                  width: duration ? ((scene.end_time - scene.start_time) / duration) * 100 : 0,
                  color: filter.accentColor
                })}
                title={`${formatTime(scene.start_time)} - ${formatTime(scene.end_time)} · ${filter.name}`}
              >
                <b>{String(scene.scene_index + 1).padStart(2, "0")}</b>
              </span>
            );
          })}
        </div>
        <div className="transition-marker-layer" aria-label="AI transition markers">
          {sceneTransitions.map(({ scene, transition: transitionId }) => {
            const transition =
              SCENE_TRANSITIONS.find((item) => item.id === transitionId) ?? SCENE_TRANSITIONS[0];
            return (
              <span
                className="transition-marker"
                key={scene.id}
                style={transitionMarkerStyle({
                  left: duration ? (scene.start_time / duration) * 100 : 0,
                  color: transition.accentColor
                })}
                title={`${formatTime(scene.start_time)} · ${transition.name}`}
              />
            );
          })}
        </div>
        <div className="time-markers">
          {markers.map((marker) => (
            <span key={marker} style={{ left: duration ? `${(marker / duration) * 100}%` : "0%" }}>
              {formatDuration(marker)}
            </span>
          ))}
        </div>
        {bundle.cuts.map((cut) => (
          <i
            className={`cut-marker ${cut.is_applied ? "is-applied" : ""}`}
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

function getBoundaryTransition(scenes: ProjectBundle["scenes"], index: number): SceneTransition {
  const scene = scenes[index];
  if (!scene || scene.scene_index === 0) return "cut";
  if (scene.transition_in !== "cut") return scene.transition_in;
  return scenes[index - 1]?.transition_out ?? "cut";
}

function timelineSegmentStyle(input: { left: number; width: number; color: string }): CSSProperties {
  return {
    left: `${input.left}%`,
    width: `${Math.max(input.width, 0.8)}%`,
    "--scene-color": input.color
  } as CSSProperties;
}

function transitionMarkerStyle(input: { left: number; color: string }): CSSProperties {
  return {
    left: `${input.left}%`,
    "--transition-color": input.color
  } as CSSProperties;
}
