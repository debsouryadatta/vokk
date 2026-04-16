import { AbsoluteFill, Audio, Video, interpolate, useCurrentFrame } from "remotion";
import type { CaptionChunk, CaptionStyle, Overlay, Project, Scene, ZoomKeyframe } from "@vokk/shared";
import { DEFAULT_FPS } from "@vokk/shared/constants";
import { CaptionOverlay } from "./CaptionOverlay";
import { OverlayLayer } from "./OverlayLayer";
import { SceneFilterOverlay, SceneTransitionOverlay, getSceneVideoFilter } from "./SceneEffects";

export type VideoCompositionProps = {
  project: Project;
  videoSrc: string | null;
  musicSrc: string | null;
  captions: CaptionChunk[];
  captionStyle: CaptionStyle;
  overlays: Overlay[];
  scenes: Scene[];
  zooms: ZoomKeyframe[];
};

export function VideoComposition({
  project,
  videoSrc,
  musicSrc,
  captions,
  captionStyle,
  overlays,
  scenes,
  zooms
}: VideoCompositionProps) {
  const frame = useCurrentFrame();
  const time = frame / DEFAULT_FPS;
  const activeZoom = zooms.find((zoom) => time >= zoom.start_time && time <= zoom.end_time);
  const scale = activeZoom
    ? interpolate(
        time,
        [activeZoom.start_time, activeZoom.end_time],
        [activeZoom.scale_from, activeZoom.scale_to],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
      )
    : 1;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0a0a0b", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `scale(${scale})`,
          transformOrigin: `${activeZoom?.position_x ?? 50}% ${activeZoom?.position_y ?? 50}%`
        }}
      >
        {videoSrc ? (
          <Video
            src={videoSrc}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: getSceneVideoFilter(scenes, time)
            }}
          />
        ) : (
          <AbsoluteFill
            style={{
              alignItems: "center",
              justifyContent: "center",
              color: "#f5f3ec",
              fontFamily: "Inter, sans-serif",
              fontSize: 52,
              fontWeight: 800
            }}
          >
            VOKK
          </AbsoluteFill>
        )}
      </AbsoluteFill>

      <SceneFilterOverlay scenes={scenes} time={time} />
      {musicSrc ? <Audio src={musicSrc} volume={project.bg_music_volume} /> : null}
      <OverlayLayer overlays={overlays} />
      <CaptionOverlay
        captions={captions}
        styleConfig={captionStyle}
        positionXPct={project.caption_position_x_pct}
        positionPct={project.caption_position_pct}
        fontSize={project.caption_font_size}
      />
      <SceneTransitionOverlay scenes={scenes} time={time} />
    </AbsoluteFill>
  );
}
