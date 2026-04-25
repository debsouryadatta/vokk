import { Composition } from "remotion";
import { getEditedDuration } from "@vokk/shared";
import { DEFAULT_FPS, EXPORT_PRESETS, SHORTS_HEIGHT, SHORTS_WIDTH } from "@vokk/shared/constants";
import { BUILTIN_CAPTION_STYLES } from "@vokk/shared/constants";
import { VideoComposition, type VideoCompositionProps } from "./VideoComposition";

const defaultProps: VideoCompositionProps = {
  project: {
    id: "preview",
    title: "Preview",
    status: "ready",
    original_path: null,
    export_path: null,
    export_progress_pct: 0,
    export_progress_label: null,
    thumbnail_path: null,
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
  musicSrc: null,
  captions: [],
  captionStyle: BUILTIN_CAPTION_STYLES[0],
  overlays: [],
  scenes: [],
  cuts: [],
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
        const durationSeconds = getEditedDuration(props.project.duration_seconds || 12, props.cuts);
        const preset = EXPORT_PRESETS.find((item) => item.id === props.project.export_preset) ?? EXPORT_PRESETS[0];

        return {
          durationInFrames: Math.max(1, Math.ceil(durationSeconds * DEFAULT_FPS)),
          width: preset.width,
          height: preset.height,
          fps: DEFAULT_FPS
        };
      }}
    />
  );
}
