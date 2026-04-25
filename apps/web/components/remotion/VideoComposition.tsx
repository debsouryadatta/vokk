import type { CSSProperties } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AbsoluteFill, Audio, Img, Sequence, Video, interpolate, useCurrentFrame } from "remotion";
import type { CaptionChunk, CaptionStyle, Cut, Overlay, Project, Scene, ZoomKeyframe } from "@vokk/shared";
import {
  buildPlaybackSegments,
  outputTimeToSourceTime,
  sourceRangeToOutputSegments,
  type PlaybackSegment
} from "@vokk/shared";
import { DEFAULT_FPS } from "@vokk/shared/constants";
import { APP_BRAND } from "@/lib/brand";
import { CaptionOverlay } from "./CaptionOverlay";
import { OverlayLayer } from "./OverlayLayer";
import { SceneFilterOverlay, SceneTransitionOverlay, getSceneVideoFilter } from "./SceneEffects";

const PREVIEW_VIDEO_TIME_SHIFT_SECONDS = 0.18;
const PREVIEW_VIDEO_FREEZE_RECOVERY_FRAMES = DEFAULT_FPS * 2;
const PREVIEW_VIDEO_RECOVERY_COOLDOWN_FRAMES = DEFAULT_FPS * 2;
const PREVIEW_VIDEO_RECOVERY_WINDOW_FRAMES = DEFAULT_FPS * 6;

export type VideoCompositionProps = {
  project: Project;
  videoSrc: string | null;
  musicSrc: string | null;
  captions: CaptionChunk[];
  captionStyle: CaptionStyle;
  overlays: Overlay[];
  scenes: Scene[];
  cuts: Cut[];
  zooms: ZoomKeyframe[];
  onVideoError?: () => void;
};

export function VideoComposition({
  project,
  videoSrc,
  musicSrc,
  captions,
  captionStyle,
  overlays,
  scenes,
  cuts,
  zooms,
  onVideoError
}: VideoCompositionProps) {
  const frame = useCurrentFrame();
  const outputTime = frame / DEFAULT_FPS;
  const segments = buildPlaybackSegments(project.duration_seconds ?? 0, cuts);
  const sourceTime = outputTimeToSourceTime(outputTime, segments);
  const activeZoom = zooms.find((zoom) => sourceTime >= zoom.start_time && sourceTime <= zoom.end_time);
  const scale = activeZoom
    ? interpolate(
        sourceTime,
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
          <SegmentedPreviewVideo
            src={videoSrc}
            segments={segments}
            onVideoError={onVideoError}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: getSceneVideoFilter(scenes, sourceTime)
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
            {APP_BRAND.name}
          </AbsoluteFill>
        )}
      </AbsoluteFill>

      <BrollLayer scenes={scenes} segments={segments} sourceTime={sourceTime} />
      <SceneFilterOverlay scenes={scenes} time={sourceTime} />
      {musicSrc ? <Audio key={musicSrc} src={musicSrc} volume={project.bg_music_volume} /> : null}
      <OverlayLayer overlays={overlays} time={sourceTime} />
      <CaptionOverlay
        captions={captions}
        time={sourceTime}
        styleConfig={captionStyle}
        positionXPct={project.caption_position_x_pct}
        positionPct={project.caption_position_pct}
        fontSize={project.caption_font_size}
      />
      <SceneTransitionOverlay scenes={scenes} time={sourceTime} />
    </AbsoluteFill>
  );
}

function SegmentedPreviewVideo({
  src,
  segments,
  onVideoError,
  style
}: {
  src: string;
  segments: PlaybackSegment[];
  onVideoError?: () => void;
  style: CSSProperties;
}) {
  return (
    <>
      {segments.map((segment, index) => (
        <Sequence
          key={`${segment.sourceStart}-${segment.sourceEnd}-${index}`}
          from={Math.round(segment.outputStart * DEFAULT_FPS)}
          durationInFrames={Math.max(1, Math.round(segment.duration * DEFAULT_FPS))}
        >
          <ResilientPreviewVideo
            src={src}
            trimBefore={Math.max(0, Math.round(segment.sourceStart * DEFAULT_FPS))}
            onVideoError={onVideoError}
            style={style}
          />
        </Sequence>
      ))}
    </>
  );
}

function BrollLayer({
  scenes,
  segments,
  sourceTime
}: {
  scenes: Scene[];
  segments: PlaybackSegment[];
  sourceTime: number;
}) {
  return (
    <>
      {scenes
        .filter((scene) => scene.broll_asset_url && scene.broll_asset_type && scene.broll_asset_type !== "none")
        .flatMap((scene) => {
          const brollStart = scene.start_time;
          const brollEnd = scene.end_time;
          const clips = sourceRangeToOutputSegments(segments, brollStart, brollEnd);
          const active = sourceTime >= brollStart && sourceTime < brollEnd;
          const progress =
            brollEnd > brollStart
              ? interpolate(sourceTime, [brollStart, brollEnd], [0, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp"
                })
              : 0;

          return clips.map((clip, index) => (
            <Sequence
              key={`${scene.id}-${clip.outputStart}-${index}`}
              from={Math.round(clip.outputStart * DEFAULT_FPS)}
              durationInFrames={Math.max(1, Math.round(clip.duration * DEFAULT_FPS))}
            >
              <AbsoluteFill style={brollFrameStyle(scene, active)}>
                {scene.broll_asset_type === "video" ? (
                  <Video
                    src={scene.broll_asset_url!}
                    muted
                    trimBefore={Math.max(
                      0,
                      scene.broll_start_frame + Math.round((clip.sourceStart - brollStart) * DEFAULT_FPS)
                    )}
                    pauseWhenBuffering
                    acceptableTimeShiftInSeconds={PREVIEW_VIDEO_TIME_SHIFT_SECONDS}
                    style={brollMediaStyle(scene, progress)}
                  />
                ) : (
                  <Img src={scene.broll_asset_url!} style={brollMediaStyle(scene, progress)} />
                )}
              </AbsoluteFill>
            </Sequence>
          ));
        })}
    </>
  );
}

function ResilientPreviewVideo({
  src,
  trimBefore,
  onVideoError,
  style
}: {
  src: string;
  trimBefore: number;
  onVideoError?: () => void;
  style: CSSProperties;
}) {
  const frame = useCurrentFrame();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const latestFrameRef = useRef(frame);
  const lastPaintedFrameRef = useRef(frame);
  const lastRecoveryFrameRef = useRef(Number.NEGATIVE_INFINITY);
  const recoveryWindowUntilFrameRef = useRef(frame + PREVIEW_VIDEO_RECOVERY_WINDOW_FRAMES);
  const hasVideoFrameWatchRef = useRef(false);
  const [recoveryKey, setRecoveryKey] = useState(0);

  latestFrameRef.current = frame;

  const markPaintProgress = useCallback(() => {
    lastPaintedFrameRef.current = latestFrameRef.current;
  }, []);

  const resetPaintWatch = useCallback(() => {
    lastPaintedFrameRef.current = latestFrameRef.current;
    recoveryWindowUntilFrameRef.current = latestFrameRef.current + PREVIEW_VIDEO_RECOVERY_WINDOW_FRAMES;
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof video.requestVideoFrameCallback !== "function") {
      hasVideoFrameWatchRef.current = false;
      return;
    }

    hasVideoFrameWatchRef.current = true;
    resetPaintWatch();

    let cancelled = false;
    let callbackHandle: number | null = null;

    const requestNextFrame = () => {
      if (cancelled) return;

      callbackHandle = video.requestVideoFrameCallback(() => {
        markPaintProgress();
        requestNextFrame();
      });
    };

    requestNextFrame();

    return () => {
      cancelled = true;
      if (callbackHandle !== null) {
        video.cancelVideoFrameCallback(callbackHandle);
      }
    };
  }, [markPaintProgress, recoveryKey, resetPaintWatch, src, trimBefore]);

  useEffect(() => {
    const video = videoRef.current;
    if (
      !video ||
      !hasVideoFrameWatchRef.current ||
      video.paused ||
      video.ended ||
      video.readyState < video.HAVE_CURRENT_DATA ||
      frame > recoveryWindowUntilFrameRef.current
    ) {
      return;
    }

    const framesSincePaint = frame - lastPaintedFrameRef.current;
    const framesSinceRecovery = frame - lastRecoveryFrameRef.current;
    if (
      framesSincePaint <= PREVIEW_VIDEO_FREEZE_RECOVERY_FRAMES ||
      framesSinceRecovery <= PREVIEW_VIDEO_RECOVERY_COOLDOWN_FRAMES
    ) {
      return;
    }

    lastRecoveryFrameRef.current = frame;
    resetPaintWatch();
    setRecoveryKey((current) => current + 1);
  }, [frame, resetPaintWatch]);

  return (
    <Video
      key={`${src}-${trimBefore}-${recoveryKey}`}
      ref={videoRef}
      src={src}
      trimBefore={trimBefore}
      pauseWhenBuffering
      acceptableTimeShiftInSeconds={PREVIEW_VIDEO_TIME_SHIFT_SECONDS}
      onCanPlay={markPaintProgress}
      onLoadedData={markPaintProgress}
      onPlaying={markPaintProgress}
      onSeeked={markPaintProgress}
      onSeeking={resetPaintWatch}
      onStalled={resetPaintWatch}
      onWaiting={resetPaintWatch}
      onError={onVideoError}
      style={style}
    />
  );
}

function brollFrameStyle(scene: Scene, active: boolean): CSSProperties {
  void scene;
  return {
    width: "100%",
    height: "100%",
    left: 0,
    top: 0,
    background: "#050505",
    opacity: active ? 1 : 0,
    overflow: "hidden",
    borderRadius: 0,
    boxShadow: "none",
    transition: "opacity 120ms ease"
  };
}

function brollMediaStyle(scene: Scene, progress: number): CSSProperties {
  const zoomScale =
    scene.broll_zoom === "ken_burns"
      ? 1.02 + progress * 0.075
      : scene.broll_zoom === "in"
        ? 1.06
        : scene.broll_zoom === "out"
          ? 1.08 - progress * 0.08
          : 1;

  return {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: `scale(${zoomScale})`,
    filter: "contrast(1.04) saturate(1.08)"
  };
}
