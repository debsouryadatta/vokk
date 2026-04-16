import type {
  AutoEditPresetId,
  CaptionStyle,
  ExportAspectRatio,
  ExportPresetId,
  SceneTransition,
  SceneVisualFilter
} from "./types";

export const QUEUE_NAME = "vokk-jobs";
export const DEFAULT_FPS = 30;
export const SHORTS_WIDTH = 1080;
export const SHORTS_HEIGHT = 1920;

export const AUTO_EDIT_PRESETS: Array<{
  id: AutoEditPresetId;
  name: string;
  description: string;
  captionStyleId: string;
  zoomIntensity: "subtle" | "balanced" | "hype";
}> = [
  {
    id: "clean_explainer",
    name: "Clean Autopilot",
    description: "Readable captions, smart trims, useful B-roll, steady pacing.",
    captionStyleId: "clean-bold",
    zoomIntensity: "subtle"
  },
  {
    id: "bold_shorts",
    name: "Viral Punch",
    description: "High-contrast captions, stronger openings, punchier movement.",
    captionStyleId: "hormozi-3",
    zoomIntensity: "balanced"
  },
  {
    id: "minimal_podcast",
    name: "Founder Calm",
    description: "Quiet captions, low visual noise, polished talking-head flow.",
    captionStyleId: "karl-minimal",
    zoomIntensity: "subtle"
  },
  {
    id: "hype_launch",
    name: "Launch Energy",
    description: "Bigger captions, warmer highlights, faster visual changes.",
    captionStyleId: "jess-flame",
    zoomIntensity: "hype"
  }
];

export const EXPORT_PRESETS: Array<{
  id: ExportPresetId;
  name: string;
  aspectRatio: ExportAspectRatio;
  width: number;
  height: number;
}> = [
  { id: "shorts_1080p", name: "TikTok/Reels/Shorts", aspectRatio: "9:16", width: 1080, height: 1920 },
  { id: "vertical_720p", name: "Vertical HD", aspectRatio: "9:16", width: 720, height: 1280 },
  { id: "instagram_feed_1080p", name: "Instagram Feed", aspectRatio: "4:5", width: 1080, height: 1350 },
  { id: "square_1080p", name: "Square", aspectRatio: "1:1", width: 1080, height: 1080 },
  { id: "youtube_1080p", name: "YouTube Full HD", aspectRatio: "16:9", width: 1920, height: 1080 },
  { id: "youtube_720p", name: "YouTube HD", aspectRatio: "16:9", width: 1280, height: 720 }
];

export const SCENE_VISUAL_FILTERS: Array<{
  id: SceneVisualFilter;
  name: string;
  description: string;
  accentColor: string;
  cssFilter: string;
}> = [
  {
    id: "none",
    name: "Natural",
    description: "Keep the original camera look.",
    accentColor: "#a8a296",
    cssFilter: "none"
  },
  {
    id: "clean_pop",
    name: "Clean Pop",
    description: "Sharper contrast and social-video saturation.",
    accentColor: "#b6f36b",
    cssFilter: "contrast(1.08) saturate(1.18) brightness(1.02)"
  },
  {
    id: "cinematic_warm",
    name: "Cinematic Warm",
    description: "Warmer skin tones with a soft film curve.",
    accentColor: "#f6b15d",
    cssFilter: "sepia(0.16) saturate(1.16) contrast(1.04) brightness(1.02)"
  },
  {
    id: "teal_orange",
    name: "Teal/Orange",
    description: "Cool shadows, warmer highlights, extra separation.",
    accentColor: "#7dd3c7",
    cssFilter: "contrast(1.08) saturate(1.24) hue-rotate(-4deg)"
  },
  {
    id: "soft_glow",
    name: "Soft Glow",
    description: "Bright, glossy bloom for reveals and optimistic beats.",
    accentColor: "#d9ff8c",
    cssFilter: "brightness(1.08) contrast(1.03) saturate(1.1)"
  },
  {
    id: "mono_noir",
    name: "Mono Noir",
    description: "Black-and-white emphasis for stakes or contrast.",
    accentColor: "#f4f0e8",
    cssFilter: "grayscale(1) contrast(1.14) brightness(0.98)"
  },
  {
    id: "vhs",
    name: "VHS",
    description: "Retro color drift and scanline texture.",
    accentColor: "#f97352",
    cssFilter: "contrast(1.12) saturate(1.16) hue-rotate(5deg)"
  }
];

export const SCENE_TRANSITIONS: Array<{
  id: SceneTransition;
  name: string;
  description: string;
  accentColor: string;
}> = [
  {
    id: "cut",
    name: "Cut",
    description: "No transition. Best for continuous thought.",
    accentColor: "#a8a296"
  },
  {
    id: "fade",
    name: "Legacy Fade",
    description: "Old soft blend. Hidden from new AI picks.",
    accentColor: "#f4f0e8"
  },
  {
    id: "slide",
    name: "Legacy Slide",
    description: "Old panel wipe. Hidden from new AI picks.",
    accentColor: "#7dd3c7"
  },
  {
    id: "scale_pop",
    name: "Scale Pop",
    description: "Quick punch-in flash for emphasis.",
    accentColor: "#b6f36b"
  },
  {
    id: "glow",
    name: "Glow",
    description: "Bright bloom flash for a reveal.",
    accentColor: "#d9ff8c"
  },
  {
    id: "burn",
    name: "Fire Burn",
    description: "Trending flame-edge flash for strong reveals and energy jumps.",
    accentColor: "#f97352"
  },
  {
    id: "glitch",
    name: "Glitch",
    description: "Digital jump for tech, AI, or surprise moments.",
    accentColor: "#ff6bcb"
  },
  {
    id: "whip",
    name: "Whip",
    description: "Fast motion streak for pacing jumps.",
    accentColor: "#7dd3c7"
  },
  {
    id: "zoom_blur",
    name: "Zoom Blur",
    description: "Radial rush into the next section.",
    accentColor: "#b6f36b"
  },
  {
    id: "snap_zoom",
    name: "Snap Zoom",
    description: "Fast punch zoom with a bright edge flash.",
    accentColor: "#f4f0e8"
  },
  {
    id: "motion_blur",
    name: "Motion Blur",
    description: "Directional blur swipe for modern Shorts pacing.",
    accentColor: "#7dd3c7"
  },
  {
    id: "speed_ramp",
    name: "Speed Ramp",
    description: "Velocity streaks for beat cuts, proof points, and big pivots.",
    accentColor: "#38bdf8"
  },
  {
    id: "light_leak",
    name: "Light Leak",
    description: "Film-style color wash for a premium reveal.",
    accentColor: "#ffd166"
  },
  {
    id: "rgb_split",
    name: "RGB Split",
    description: "Chromatic split for AI, code, and tool-call beats.",
    accentColor: "#ff6bcb"
  },
  {
    id: "datamosh",
    name: "Datamosh",
    description: "Blocky digital smear for AI, code, failure, and surprise moments.",
    accentColor: "#a78bfa"
  },
  {
    id: "liquid_warp",
    name: "Liquid Warp",
    description: "A stretchy portal-style warp for dramatic visual switches.",
    accentColor: "#22d3ee"
  },
  {
    id: "shutter",
    name: "Shutter",
    description: "Quick camera shutter blink for proof and example cuts.",
    accentColor: "#f4f0e8"
  }
];

export const FILLER_WORDS = new Set([
  "um",
  "uh",
  "erm",
  "hmm",
  "like",
  "basically",
  "actually",
  "you know",
  "i mean"
]);

type CaptionStyleSeed = Pick<
  CaptionStyle,
  "id" | "name" | "template_category" | "font_family" | "color_main" | "color_highlight" | "color_shadow"
> &
  Partial<Omit<CaptionStyle, "id" | "name" | "template_category" | "font_family" | "color_main" | "color_highlight" | "color_shadow">>;

const captionStyle = (style: CaptionStyleSeed): CaptionStyle => ({
  font_weight: 900,
  letter_spacing: 0,
  stroke_width: 0,
  background_type: "shadow",
  text_case: "uppercase",
  animation: "pop",
  accent_font_family: null,
  accent_mode: "highlight",
  layout_style: "inline",
  style_tags: ["trend"],
  safe_area_pct: 8,
  max_words_per_chunk: 4,
  max_lines: 2,
  emoji_mode: false,
  is_builtin: true,
  ...style
});

export const BUILTIN_CAPTION_STYLES: CaptionStyle[] = [
  captionStyle({
    id: "kelly-script",
    name: "Kelly Script",
    template_category: "Trend",
    font_family: "Inter",
    accent_font_family: "Playfair Display",
    accent_mode: "cursive",
    layout_style: "mixed_script",
    text_case: "lowercase",
    color_main: "#FFFFFF",
    color_highlight: "#F1E1D0",
    color_shadow: "#0E0E0F",
    style_tags: ["new", "trend", "premium"]
  }),
  captionStyle({
    id: "claire-soft",
    name: "Claire Soft",
    template_category: "New",
    font_family: "Plus Jakarta Sans",
    background_type: "pill",
    color_main: "#1B1B1E",
    color_highlight: "#FFFFFF",
    color_shadow: "#F0DFD3",
    style_tags: ["new", "speakers"]
  }),
  captionStyle({
    id: "michael-block",
    name: "Michael Block",
    template_category: "Trend",
    font_family: "Montserrat",
    accent_mode: "box",
    layout_style: "word_boxes",
    color_main: "#FFFFFF",
    color_highlight: "#222222",
    color_shadow: "#EDEDED",
    style_tags: ["new", "trend", "speakers"]
  }),
  captionStyle({
    id: "matt-pop",
    name: "Matt Pop",
    template_category: "Trend",
    font_family: "Bebas Neue",
    accent_mode: "underline",
    color_main: "#F8F7F1",
    color_highlight: "#FF6A3D",
    color_shadow: "#141414",
    stroke_width: 1,
    style_tags: ["new", "trend"]
  }),
  captionStyle({
    id: "bob-clean",
    name: "Bob Clean",
    template_category: "Speakers",
    font_family: "Inter",
    font_weight: 800,
    text_case: "title",
    color_main: "#FAFAF8",
    color_highlight: "#C9F56D",
    color_shadow: "#121212",
    style_tags: ["speakers"]
  }),
  captionStyle({
    id: "molly-label",
    name: "Molly Label",
    template_category: "Trend",
    font_family: "Inter",
    accent_mode: "badge",
    layout_style: "badge",
    background_type: "none",
    color_main: "#111111",
    color_highlight: "#111111",
    color_shadow: "#F3F3F3",
    style_tags: ["new", "trend", "premium"]
  }),
  captionStyle({
    id: "jess-flame",
    name: "Jess Flame",
    template_category: "Trend",
    font_family: "Bangers",
    color_main: "#FF6A3D",
    color_highlight: "#FFD166",
    color_shadow: "#101010",
    stroke_width: 1,
    style_tags: ["new", "trend"]
  }),
  captionStyle({
    id: "jack-drop",
    name: "Jack Drop",
    template_category: "Speakers",
    font_family: "Manrope",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#111111",
    style_tags: ["speakers"]
  }),
  captionStyle({
    id: "nick-marker",
    name: "Nick Marker",
    template_category: "Trend",
    font_family: "Permanent Marker",
    font_weight: 700,
    text_case: "title",
    color_main: "#FFFFFF",
    color_highlight: "#9BE564",
    color_shadow: "#101010",
    style_tags: ["trend"]
  }),
  captionStyle({
    id: "laura-lime",
    name: "Laura Lime",
    template_category: "New",
    font_family: "Inter",
    accent_mode: "box",
    layout_style: "badge",
    color_main: "#111111",
    color_highlight: "#111111",
    color_shadow: "#D9FF52",
    style_tags: ["new", "trend"]
  }),
  captionStyle({
    id: "caleb-noir",
    name: "Caleb Noir",
    template_category: "Premium",
    font_family: "Roboto Condensed",
    background_type: "pill",
    color_main: "#F7F7F3",
    color_highlight: "#F7F7F3",
    color_shadow: "#050505",
    style_tags: ["premium", "speakers"]
  }),
  captionStyle({
    id: "kendrick-neon",
    name: "Kendrick Neon",
    template_category: "Trend",
    font_family: "Bricolage Grotesque",
    accent_mode: "box",
    color_main: "#111111",
    color_highlight: "#111111",
    color_shadow: "#65FF4F",
    style_tags: ["trend", "premium"]
  }),
  captionStyle({
    id: "lewis-shadow",
    name: "Lewis Shadow",
    template_category: "Speakers",
    font_family: "Inter",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#090909",
    style_tags: ["speakers"]
  }),
  captionStyle({
    id: "doug-comic",
    name: "Doug Comic",
    template_category: "Trend",
    font_family: "Anton",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#000000",
    stroke_width: 1.5,
    style_tags: ["trend"]
  }),
  captionStyle({
    id: "carlos-classic",
    name: "Carlos Classic",
    template_category: "Premium",
    font_family: "Oswald",
    color_main: "#F7F4EF",
    color_highlight: "#F7F4EF",
    color_shadow: "#171717",
    stroke_width: 1,
    style_tags: ["premium", "speakers"]
  }),
  captionStyle({
    id: "luke-impact",
    name: "Luke Impact",
    template_category: "Speakers",
    font_family: "Anton",
    color_main: "#FFFFFF",
    color_highlight: "#B6F36B",
    color_shadow: "#121212",
    style_tags: ["speakers"]
  }),
  captionStyle({
    id: "mark-stroke",
    name: "Mark Stroke",
    template_category: "Premium",
    font_family: "Oswald",
    color_main: "#EDEDED",
    color_highlight: "#FFFFFF",
    color_shadow: "#888888",
    stroke_width: 1,
    style_tags: ["premium"]
  }),
  captionStyle({
    id: "sara-serif",
    name: "Sara Serif",
    template_category: "Premium",
    font_family: "Playfair Display",
    font_weight: 800,
    text_case: "title",
    color_main: "#FFF7EA",
    color_highlight: "#F9D7C2",
    color_shadow: "#161616",
    style_tags: ["premium", "speakers"]
  }),
  captionStyle({
    id: "dan-2",
    name: "Dan 2",
    template_category: "Trend",
    font_family: "Roboto Condensed",
    accent_mode: "box",
    background_type: "none",
    color_main: "#111111",
    color_highlight: "#111111",
    color_shadow: "#E4FF3F",
    style_tags: ["trend"]
  }),
  captionStyle({
    id: "hormozi-4",
    name: "Hormozi 4",
    template_category: "Trend",
    font_family: "Anton",
    color_main: "#FFEA45",
    color_highlight: "#FFFFFF",
    color_shadow: "#121212",
    stroke_width: 1,
    style_tags: ["trend", "speakers"]
  }),
  captionStyle({
    id: "dan-italic",
    name: "Dan Italic",
    template_category: "Speakers",
    font_family: "Oswald",
    accent_font_family: "Playfair Display",
    accent_mode: "cursive",
    text_case: "lowercase",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#0F0F0F",
    style_tags: ["speakers", "trend"]
  }),
  captionStyle({
    id: "devin-bar",
    name: "Devin Bar",
    template_category: "Premium",
    font_family: "Montserrat",
    background_type: "pill",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#0B0B0C",
    style_tags: ["premium"]
  }),
  captionStyle({
    id: "ella-glow",
    name: "Ella Glow",
    template_category: "Premium",
    font_family: "Plus Jakarta Sans",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#3F3F3F",
    style_tags: ["premium", "speakers"]
  }),
  captionStyle({
    id: "tracy-soft",
    name: "Tracy Soft",
    template_category: "Speakers",
    font_family: "Nunito Sans",
    color_main: "#FFFFFF",
    color_highlight: "#BDE8FF",
    color_shadow: "#222222",
    style_tags: ["speakers"]
  }),
  captionStyle({
    id: "hormozi-1",
    name: "Hormozi 1",
    template_category: "Trend",
    font_family: "Anton",
    layout_style: "spotlight",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#0C0C0C",
    style_tags: ["trend"]
  }),
  captionStyle({
    id: "hormozi-2",
    name: "Hormozi 2",
    template_category: "Trend",
    font_family: "Bebas Neue",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#060606",
    stroke_width: 1,
    style_tags: ["trend"]
  }),
  captionStyle({
    id: "hormozi-3",
    name: "Hormozi 3",
    template_category: "Trend",
    font_family: "Anton",
    color_main: "#FFFFFF",
    color_highlight: "#FF6A3D",
    color_shadow: "#0B0B0C",
    style_tags: ["trend"]
  }),
  captionStyle({
    id: "hormozi-5",
    name: "Hormozi 5",
    template_category: "Trend",
    font_family: "Roboto Condensed",
    font_weight: 800,
    text_case: "title",
    color_main: "#FFFFFF",
    color_highlight: "#DDDDDD",
    color_shadow: "#181818",
    style_tags: ["trend"]
  }),
  captionStyle({
    id: "william-card",
    name: "William Card",
    template_category: "New",
    font_family: "Montserrat",
    accent_mode: "box",
    background_type: "none",
    color_main: "#151515",
    color_highlight: "#151515",
    color_shadow: "#FFE14D",
    style_tags: ["new", "premium"]
  }),
  captionStyle({
    id: "leon-tag",
    name: "Leon Tag",
    template_category: "Emoji",
    font_family: "Inter",
    accent_mode: "emoji",
    layout_style: "badge",
    color_main: "#FFFFFF",
    color_highlight: "#FFFFFF",
    color_shadow: "#F15B2A",
    emoji_mode: true,
    style_tags: ["emoji", "trend"]
  }),
  captionStyle({
    id: "ali-panel",
    name: "Ali Panel",
    template_category: "Premium",
    font_family: "Inter",
    background_type: "pill",
    color_main: "#111111",
    color_highlight: "#111111",
    color_shadow: "#F2F2F2",
    style_tags: ["premium", "speakers"]
  }),
  captionStyle({
    id: "beast-italic",
    name: "Beast Italic",
    template_category: "Trend",
    font_family: "Oswald",
    accent_font_family: "Playfair Display",
    accent_mode: "cursive",
    text_case: "title",
    color_main: "#FFFFFF",
    color_highlight: "#EFE9DF",
    color_shadow: "#0C0C0C",
    style_tags: ["trend", "premium"]
  }),
  captionStyle({
    id: "maya-gold",
    name: "Maya Gold",
    template_category: "Premium",
    font_family: "DM Sans",
    color_main: "#F5B94B",
    color_highlight: "#FFFFFF",
    color_shadow: "#24160B",
    style_tags: ["premium"]
  }),
  captionStyle({
    id: "karl-minimal",
    name: "Karl Minimal",
    template_category: "Speakers",
    font_family: "Inter",
    font_weight: 700,
    text_case: "title",
    color_main: "#F7F7F7",
    color_highlight: "#D0D0D0",
    color_shadow: "#151515",
    style_tags: ["speakers"]
  }),
  captionStyle({
    id: "iman-light",
    name: "Iman Light",
    template_category: "Premium",
    font_family: "Manrope",
    font_weight: 600,
    text_case: "lowercase",
    color_main: "#EDEDED",
    color_highlight: "#F6F6F6",
    color_shadow: "#181818",
    style_tags: ["premium"]
  }),
  captionStyle({
    id: "clean-bold",
    name: "Clean Bold",
    template_category: "Technical",
    font_family: "Inter",
    color_main: "#FAFAF8",
    color_highlight: "#B6F36B",
    color_shadow: "#111111",
    style_tags: ["speakers"]
  }),
  captionStyle({
    id: "code-terminal",
    name: "Code Terminal",
    template_category: "Technical",
    font_family: "JetBrains Mono",
    font_weight: 800,
    background_type: "pill",
    text_case: "lowercase",
    animation: "fade",
    color_main: "#EAFBF4",
    color_highlight: "#4EE59D",
    color_shadow: "#06130E",
    safe_area_pct: 9,
    max_words_per_chunk: 5,
    max_lines: 3,
    style_tags: ["speakers", "premium"]
  }),
  captionStyle({
    id: "simple-outline",
    name: "Simple Outline",
    template_category: "Classic",
    font_family: "Arial",
    background_type: "outline",
    color_main: "#FFFFFF",
    color_highlight: "#FFEB70",
    color_shadow: "#000000",
    stroke_width: 2,
    animation: "fade",
    style_tags: ["speakers"]
  })
];
