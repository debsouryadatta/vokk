import { Composition } from "remotion";
import { DEFAULT_FPS, SHORTS_HEIGHT, SHORTS_WIDTH } from "@vokk/shared/constants";
import { BUILTIN_CAPTION_STYLES } from "@vokk/shared/constants";
import { VideoComposition, type VideoCompositionProps } from "./VideoComposition";

const defaultProps: VideoCompositionProps = {
  project: {
    id: "preview",
    title: "Preview",
    status: "ready",
    original_path: null,
    export_path: null,
    duration_seconds: 12,
    aspect_ratio: "9:16",
    export_preset: "shorts_1080p",
    auto_edit_preset: "clean_explainer",
    brand_kit_id: "default",
    bg_music_path: null,
    bg_music_volume: 0.12,
    caption_style_id: "clean-bold",
    caption_position_x_pct: 50,
    caption_position_pct: 55,
    caption_font_size: 44,
    created_at: new Date().toISOString()
  },
  videoSrc: null,
  captions: [],
  captionStyle: BUILTIN_CAPTION_STYLES[0],
  overlays: [],
  scenes: [],
  zooms: []
};

export function RemotionRoot() {
  return (
    <Composition
      id="VokkVideo"
      component={VideoComposition}
      durationInFrames={DEFAULT_FPS * 12}
      fps={DEFAULT_FPS}
      width={SHORTS_WIDTH}
      height={SHORTS_HEIGHT}
      defaultProps={defaultProps}
      calculateMetadata={({ props }) => {
        const durationSeconds = props.project.duration_seconds || 12;
        const isWide = props.project.aspect_ratio === "16:9";
        const isSquare = props.project.aspect_ratio === "1:1";

        return {
          durationInFrames: Math.max(1, Math.ceil(durationSeconds * DEFAULT_FPS)),
          width: isWide ? 1920 : isSquare ? 1080 : SHORTS_WIDTH,
          height: isWide ? 1080 : isSquare ? 1080 : SHORTS_HEIGHT,
          fps: DEFAULT_FPS
        };
      }}
    />
  );
}
