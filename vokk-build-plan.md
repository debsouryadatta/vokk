# VOKK — Local Build Plan
> AI-powered short-form vertical video editor · Personal use · Mac-local
> Stack: Next.js · TypeScript · Remotion · AssemblyAI · SQLite · BullMQ · Redis (Docker) · FFmpeg · OpenAI APIs

---

## Overview

VOKK is a personal, locally-run AI video editor for vertical short-form content (9:16, max 2–3 min). You record a talking-head video explaining a technical concept, drop it into VOKK, and it auto-generates a polished first draft: synced captions, a hook title, AI-placed B-rolls/images/GIFs from Pexels or your own files, zooms, transitions, and later local-folder background music/sound effects — all editable from a two-panel UI before exporting to MP4.

**No cloud infra needed.** Everything — files, database, job queue, workers — runs on your Mac. No auth, no payments, no S3.

**North star:** Submagic-style speed for one creator, not Submagic-scale SaaS. The app should turn a raw explainer into a ready-to-post draft first, then let you fix the details.

---

## Submagic Benchmark & VOKK Direction

**Web-checked April 16, 2026:** Submagic's current flow is upload/link → AI edit → customize → export/publish. Their public site and help docs emphasize auto captions, silence removal, B-rolls, key moment detection, caption templates, hook titles, clean audio, music, images/GIFs, transitions, zooms, text-based trimming, brand kits, and export presets.

Sources:
- Submagic homepage: https://www.submagic.co/
- Submagic AI captions: https://www.submagic.co/ai-caption
- Submagic step-by-step guide: https://care.submagic.co/en/article/how-to-use-submagic-step-by-step-guide-pafx7o/
- Submagic B-roll help: https://care.submagic.co/en/article/how-to-add-b-rolls-in-submagic-1kk7vj0/
- Submagic AI Auto Edit help: https://care.submagic.co/en/article/how-to-use-ai-auto-edit-in-submagic-gaxw7t/

What VOKK should copy:
- **One-click draft:** after upload, create a watchable first edit automatically.
- **Caption-first editing:** captions are the main editing surface, with word highlights, emojis, line breaks, and style templates.
- **Contextual B-roll:** transcript-aware B-roll/image/GIF placement with easy swap, timing, transition, and layout controls.
- **Engagement polish:** hook title, zooms, transitions, music, and sound effects should be optional but easy.
- **Text-based trimming:** remove sentences, words, silences, and bad takes without forcing timeline editing first.
- **Export presets:** TikTok/Reels/Shorts-friendly aspect ratio and quality presets.

What VOKK should not copy for v1:
- SaaS accounts, teams, client workspaces, scheduling, analytics, API/webhooks, AI avatars, or long-form clipping at scale.
- 4K/60fps as the default. Local v1 should export 1080×1920 at 30fps first, then add 2K/4K and 60fps later if local rendering stays fast.

---

## Local Infrastructure

```
Mac (localhost)
├── Next.js dev server         → http://localhost:3000
├── BullMQ Worker              → Node.js background worker process
├── Redis (Docker container)   → localhost:6379
├── SQLite DB                  → ~/vokk/data/vokk.db
└── Local file storage         → ~/vokk/data/uploads/, exports/, cache/, music/, sfx/
```

**FFmpeg** — check availability with `which ffmpeg`. Install via Homebrew if missing: `brew install ffmpeg`.

---

## AI Model Strategy (OpenAI API)

Use the right model for each task. Do NOT use GPT-4o-era models for new work — optimize for quality, latency, and cost with the current GPT-5.4 family.

**Web-checked April 16, 2026:** OpenAI's model docs recommend `gpt-5.4` as the flagship model for complex reasoning and coding, with `gpt-5.4-mini` and `gpt-5.4-nano` for lower-latency/lower-cost workloads. OpenAI's GPT-5.4 mini/nano release notes position mini for fast, capable high-volume workflows and nano for classification, data extraction, and ranking. Image generation should move from `gpt-image-1` to `gpt-image-1.5` for final quality, with `gpt-image-1-mini` as the draft/cost option.

Sources:
- OpenAI models guide: https://developers.openai.com/api/docs/models
- GPT-5.4 model page: https://developers.openai.com/api/docs/models/gpt-5.4
- GPT-5.4 mini/nano release: https://openai.com/index/introducing-gpt-5-4-mini-and-nano/
- GPT Image 1.5 model page: https://developers.openai.com/api/docs/models/gpt-image-1.5

| Task | Model | Reason |
|---|---|---|
| Scene segmentation from transcript | **gpt-5.4-mini** | Better judgment for scene boundaries and B-roll intent while staying fast/cost-aware |
| B-roll keyword generation per scene | **gpt-5.4-nano** | Simple structured extraction/ranking where latency and cost matter most |
| AI Hook Title generation | **gpt-5.4** | Creative, nuanced copywriting where quality matters more than token cost |
| Remove bad takes detection | **gpt-5.4-mini** | Needs enough judgment to distinguish repeats/stumbles from intentional phrasing |
| AI Thumbnail — frame description | **gpt-5.4** (vision) | Best-quality visual judgment for choosing the strongest face/frame/title fit |
| AI-generated thumbnail image | **gpt-image-1.5** | Latest higher-quality image generation model; use `gpt-image-1-mini` for drafts |
| Silence/filler word detection | AssemblyAI | Native feature, better than GPT for audio analysis |
| Caption clean-up / correction | **gpt-5.4-nano** | Fast, cheap transcript cleanup with structured output |
| Music mood classification *(later/local)* | **gpt-5.4-nano** | Lightweight category classification for local tracks only: Hype / Inspiring / Calm / Podcast |
| Auto zoom moment selection | **gpt-5.4-mini** | Needs better judgment than nano to identify visually meaningful emphasis moments |

**Principle:** `gpt-5.4-nano` for cheap structured extraction/classification. `gpt-5.4-mini` for scene planning, multimodal utility work, and judgment-heavy batch tasks. `gpt-5.4` for creative quality, visual judgment, and anything user-facing where "good enough" will feel cheap. `gpt-image-1.5` for final image generation; `gpt-image-1-mini` for draft thumbnails. Avoid `gpt-5.4-pro` for local v1 unless a specific task repeatedly fails on `gpt-5.4`.

**Default reasoning settings:** start with `reasoning.effort: none` for nano cleanup/classification, `low` for mini scene/B-roll/zoom work, and `low` or `medium` for `gpt-5.4` creative/vision tasks. Increase only after spot checks show worse outputs.

---

## UI Layout (Two-Panel)

```
┌──────────────────────────┬──────────────────────────┐
│  LEFT PANEL              │  RIGHT PANEL             │
│  ─ Auto Edit checklist   │  ─ Live video preview    │
│  ─ Captions / Scenes     │  ─ 9:16 vertical frame   │
│  ─ B-roll asset picker   │  ─ Play / Seek controls  │
│  ─ Hook / Audio / Brand  │  ─ Export preset toggle  │
│  ─ AI Tools panel        │  ─ Export button         │
└──────────────────────────┴──────────────────────────┘
         Bottom: transcript-aware waveform timeline with scrubber
```

Top bar:
- Project name + save status
- **Auto Edit** button to regenerate selected draft layers
- Template selector: Clean Explainer / Bold Shorts / Minimal Podcast / Hype Launch
- Export preset: TikTok/Reels/Shorts 9:16, Square 1:1, YouTube 16:9
- "Open in Finder" after export

Left panel tabs:
- **Draft**: readiness checklist, hook title, missing B-roll warnings, export quality checks
- **Captions**: caption text, word highlights, emojis, line breaks, caption template
- **Scenes**: scene cards, B-roll/media per scene, transitions, zooms
- **Trim**: text-based deletion + waveform cuts
- **Audio**: music, volume ducking, clean audio, sound effects
- **Brand**: reusable fonts, colors, logos, caption templates, default intro style

---

## Default One-Click Workflow

This is the target "Submagic-like" experience for VOKK:

1. Drop in a talking-head explainer video.
2. Choose a style preset and keep the default auto-edit toggles on.
3. Worker transcribes, chunks captions, detects silences/bad takes, segments scenes, creates a hook title, searches Pexels B-roll, adds zooms/transitions, optionally assigns local music if files exist, and prepares a draft.
4. Editor opens on the Draft tab with a playable result and a short checklist: captions ready, hook ready, B-roll coverage %, silence cuts available, optional music status, export preset selected.
5. User tweaks only what feels wrong: caption words, B-roll choice, hook title, music volume, trim cuts.
6. Export a platform-ready MP4 locally.

Default auto-edit toggles:
- AI Captions: on
- Hook Title: on
- Auto B-rolls: on
- Auto Zooms: on, conservative
- Transitions: on, subtle
- Background Music: later/local only; on only if `~/vokk/data/music/` has tracks
- Sound Effects: off by default for technical explainers
- Remove Silences: suggest only; do not auto-cut until user approves
- Remove Bad Takes: mark only; do not auto-cut until user approves

---

## Phase 1 — Core Pipeline (MVP)

### 1.0 Project Creation & Style Preset
- Dashboard has a single primary action: "Create New Short"
- User chooses a local video file and optional style preset before upload
- Default style preset for technical explainers: clean bold captions, restrained zooms, subtle transitions, no SFX
- Persist `auto_edit_preset`, `brand_kit_id`, and export preset on the project
- Preset can be changed later without re-transcribing

### 1.1 Video Upload (Local)
- Drag-and-drop or file picker in browser
- File is copied to `~/vokk/data/uploads/{project-id}/original.mp4`
- Supported: MP4, MOV, WebM — max duration 3 minutes
- On upload complete → queue `process_video` BullMQ job
- Show upload + processing progress bar in UI

### 1.2 Transcription — AssemblyAI
- Worker sends local file to AssemblyAI API (upload to their temp storage)
- Model: AssemblyAI **Universal-3 Pro** for highest accuracy on English technical explainers
- Fallback: AssemblyAI **Universal-2** if broad 99-language support matters more than English accuracy
- Request word-level timestamps for every spoken word
- Request filler-word/disfluency capture and use timestamp gaps for silence suggestions
- Store raw transcript JSON in SQLite `transcripts` table
- AssemblyAI is chosen over local Whisper because: stronger hosted timestamp output, model prompting/keyterms for technical terms, no GPU required on Mac

Sources:
- AssemblyAI models: https://www.assemblyai.com/docs/getting-started/models
- AssemblyAI word-level timestamps: https://www.assemblyai.com/docs/speech-to-text/pre-recorded-audio/word-level-timestamps

### 1.3 Caption Chunk Generation
- Group transcript words into caption chunks: 2–5 words per chunk, max 3 lines
- Each chunk: `{ id, start_time, end_time, text, words: [{word, start, end, highlight?, emoji?, line_break_after?}] }`
- Chunks stored in SQLite `captions` table
- Optional `gpt-5.4-nano` pass: clean up filler words ("um", "uh", "like") from chunks before display
- Generate emphasis scores for important words so templates can highlight only the useful words, not every word

### 1.4 Caption Rendering in Remotion
- Remotion `<Player>` component in right panel shows live preview
- Caption overlay component reads current frame → finds active chunk → renders text
- **Karaoke word highlighting**: active word gets accent color, others stay white
- Caption position: vertical % slider (default 55% from top, persisted in DB)
- Font size: px slider (default 44px)
- Renders at 9:16 (1080×1920 logical, displayed scaled-down in browser)

### 1.5 Caption Style Presets
Build at minimum 12 preset styles for MVP and leave room for 35+ later. Each style config (stored as JSON in `caption_styles` table):
- `font_family` (loaded from Google Fonts CDN or Fontshare CDN)
- `font_weight`, `letter_spacing`, `stroke_width`
- `color_main`, `color_highlight`, `color_shadow`
- `background`: pill / shadow / outline / none
- `text_case`: uppercase / title / lowercase
- `animation`: pop / slide-up / fade / bounce
- `emoji_mode`: boolean
- `safe_area_pct`, `max_words_per_chunk`, `max_lines`

User selects style from a grid picker — live preview updates immediately.

### 1.6 Caption Editing
- Editable list view: each chunk is an inline-editable text row
- Timestamp range shown per row (`2.24 – 3.84`)
- Edit text → change persists in SQLite, re-renders in Remotion preview
- Toggle visibility per row (hide icon)
- `+` button between rows to add manual caption chunk
- Filler words highlighted in red (from AssemblyAI disfluency) — one-click delete
- Per-word controls: highlight, unhighlight, add emoji, force line break, merge with next chunk
- Drag caption in the preview to set global caption position

### 1.7 Video Preview Panel (Right)
- Remotion `<Player>` embedded, low-res preview (540p for speed)
- Play / Pause / Seek
- Current time / total duration
- Aspect ratio toggle: 9:16 (default), 16:9, 1:1
- Export triggers full 1080p render (see Phase 1.8)
- Safe-area guides for TikTok/Reels/Shorts UI overlays

### 1.8 Waveform Timeline (Bottom)
- FFmpeg `showwavespic` generates waveform PNG on processing → saved locally
- Displayed as scrollable timeline with second markers
- Draggable playhead
- Zoom slider + Fit Zoom button
- Undo / Redo (Cmd+Z / Cmd+Shift+Z)
- Cut tool + Delete selection
- Transcript text stays linked to waveform selection so users can delete by words/sentences later

### 1.9 Local Export
- Remotion renders final composition locally (Node.js render, not Lambda)
- Output: `~/vokk/data/exports/{project-id}/final.mp4`
- 1080×1920, H.264, 30fps
- Progress shown in UI
- "Open in Finder" button after export complete
- Export presets: TikTok/Reels/Shorts 9:16, Square 1:1, YouTube 16:9

---

## Phase 2 — Scenes & B-Roll Engine

### 2.0 AI Auto Edit Draft
- "Auto Edit" creates or regenerates these layers independently: captions, hook title, scene segmentation, B-rolls, zooms, transitions, and later optional local music/SFX cues
- Store the auto-edit result as editable draft layers, not as a baked video
- Each generated layer has `source = ai` so user changes can be preserved when regenerating other layers
- Draft checklist shows B-roll coverage %, caption confidence warnings, detected silences, detected bad takes, and export readiness
- Regeneration options: "Regenerate all", "Only B-roll", "Only hook", "Only zooms"; add "Only music" later after local music support exists

### 2.1 AI Scene Segmentation
- Send full transcript to **gpt-5.4-mini** with prompt:
  > "Split this transcript into logical scene segments, each representing one complete idea. Return JSON array: `[{start_time, end_time, summary, broll_keyword, broll_search_query}]`. broll_search_query should be optimized for finding relevant tech B-roll footage on Pexels."
- Scenes stored in SQLite `scenes` table
- Scenes list rendered in left panel (scrollable vertical list)
- Each scene card: thumbnail (extracted frame via FFmpeg), timestamp, transcript excerpt
- Keep scenes shorter for Shorts pacing: usually 3–8 seconds, but avoid cutting a sentence mid-thought

### 2.2 AI Auto B-Roll Placement (Pexels)
- "AI Auto B-rolls" button triggers placement for all scenes in one batch
- For each scene, use `broll_search_query` to call **Pexels Videos API**
  - Prefer portrait/vertical results for 9:16 projects; fallback to landscape when relevance is much better
  - Prefer clips with simple motion, clean framing, and no distracting text overlays
  - Pick top result automatically
- Download chosen clip to `~/vokk/data/uploads/{project-id}/brolls/{scene-id}.mp4`
- Store clip local path in `scenes` table
- Inject B-roll into Remotion `<Series>` at scene's start time
- B-roll overlays main video (full-replace mode default; pip mode optional)
- If stock B-roll is weak, prefer custom screenshots/images or leave the talking head visible instead of forcing irrelevant footage
- B-roll coverage target for technical explainers: 40–70%, not 100%, so the video still feels personal

> **Why Pexels now:** use Pexels as the primary stock image/video API because the Pixabay API path is unreliable right now. If Pexels results are weak, VOKK should fall back to custom screenshots/images or no B-roll instead of forcing irrelevant media.

Source: https://www.pexels.com/api/documentation/

### 2.3 B-Roll Asset Picker (Per Scene)
Click any scene thumbnail to open asset picker. Three tabs:

**Tab: B-rolls (Pexels Stock Video)**
- Search bar + "Search Pexels" button
- Results: 3-column grid, thumbnail + duration badge
- Filters: Orientation (Vertical / Landscape), Category
- Click to preview in a mini-player, double-click to apply
- Saves clip locally on apply

**Tab: Images**
- Sub-tabs: **Pexels Stock Images**, **My Images**, **GIFs/Stickers**
- Pexels Photos API: search and display static image results
- My Images: drag-and-drop uploader → saves to `~/vokk/data/uploads/{project-id}/custom/`
- Custom images can be your own screenshots, diagrams, code snippets, etc.
- Applied image is shown as a static frame for the scene duration
- GIFs/Stickers: local uploads first; optional online provider can be added later

**Tab: Saved**
- Previously used / saved assets from past searches
- Stored in SQLite `saved_assets` table with local cached path
- "Use more like this" regenerates the scene query from the selected asset

### 2.4 B-Roll Edit Controls (Per Scene Popover)
Right-click any scene B-roll thumbnail:
- **Layout**: Rounded / Square / Full screen
- **Starting Frame**: scrubber to pick which frame of B-roll to start from
- **Position X / Y**: % sliders
- **Zoom**: None / In / Out / Ken Burns effect
- **Transition In / Out**: cut / fade / slide / scale pop
- **Timing**: start offset and duration inside the scene
- **Change Asset** → opens asset picker
- **Delete** → removes B-roll, scene reverts to main camera

### 2.5 Manual B-Roll Insertion
- `+` button between any two scenes in scene list
- Opens asset picker to insert B-roll at that exact timestamp
- Duration = selectable (match scene length or custom)

### 2.6 Hook Title & Intro Overlay
- Generate 3 hook title options from the transcript, especially the first 10–20 seconds
- Default overlay duration: 2.5–4 seconds at the beginning of the video
- User can edit text, font, color, position, animation, and duration
- Store hook title as a generic overlay so it can be rendered, hidden, duplicated, or replaced later
- Use **gpt-5.4** because this is visible creative copy and weak hooks make the whole edit feel worse

### 2.7 Auto Zooms, Transitions & Pacing
- Use **gpt-5.4-mini** to find high-emphasis moments from transcript words, pauses, and scene boundaries
- Conservative default for technical explainers: 3–8 zooms per minute, max 1.08× scale unless user selects a hype preset
- Auto transitions only between B-roll/media changes, not between every spoken sentence
- Store zooms and transitions as editable keyframes in Remotion data
- User controls intensity: Off / Subtle / Balanced / Hype

### 2.8 Brand Kit & Reusable Templates
- Personal Brand Kit stores default fonts, colors, caption preset, logo/handle overlay, safe-area preferences, and default export preset
- Brand Kit is optional but should be built early because it prevents repetitive styling work
- Brand Kit assets are local only and reusable across projects
- Later: multiple brand kits if needed, but v1 can ship with a single default profile

---

## Phase 3 — Audio & Music

### 3.1 Background Music *(Later, Local Folder Only)*
- Do not implement online music search in the first build
- Starter pack exists under `data/music/`: 30 Incompetech/Kevin MacLeod MP3 tracks grouped by use case, with `manifest.json`, `README.md`, and `CREDITS.md`
- These starter tracks are CC BY 4.0 and require visible attribution when published; preserve/export credits from `data/music/CREDITS.md`
- User can manually add more royalty-free tracks later, including tracks from Pixabay Music, into `~/vokk/data/music/`
- VOKK scans the local music folder and lets the user pick from available MP3/WAV files
- Later auto-assign a default track only if local music files exist
- Later mood selection can parse transcript sentiment with **gpt-5.4-nano** → pick category (Hype / Inspiring / Calm / Podcast), using local track metadata only
- FFmpeg applies music as audio mix: voice at 100%, music at 12% volume (`amix` + `volume` filter)
- Mixed audio baked into final export
- Add simple ducking later: lower music under speech, optionally rise during silent intro/outro

### 3.2 Local Music Picker *(Later)*
- "Audio" button in right panel header opens Music Picker panel
- **Local Library** tab: list files from `~/vokk/data/music/`
- **My Music** tab: upload custom MP3/WAV → saved locally
- **Favorites**: starred tracks saved via `music_tracks.is_favorite`
- Apply track → replaces current BG music in composition
- Volume slider (0–100%)
- Remove Music option

### 3.3 Clean Audio
- "Clean Audio" normalizes loudness and reduces background noise using FFmpeg filters first
- Default filters: `loudnorm`, `highpass`, optional `anlmdn`
- Store original audio untouched; render clean mix only for preview/export
- Add before/after toggle in Audio tab

### 3.4 Sound Effects *(Optional Polish)*
- Local bundled SFX library under `~/vokk/data/sfx/`
- SFX categories: pop, whoosh, click, riser, subtle hit
- Off by default for technical explainers; presets can enable subtle caption pops or transition whooshes
- SFX cues are editable and rendered as a separate audio layer

---

## Phase 4 — AI Tools Panel

Accessed via "AI Tools" button top-right of right panel.

### Edit Section
| Button | Action |
|---|---|
| Captions | Navigate to caption style picker (Phase 1.5) |
| Edit Scenes | Navigate to scene list (Phase 2.1) |
| Trim Video | Open waveform trim view |

### AI Boost Section (Toggles)
| Feature | Toggle | Implementation |
|---|---|---|
| AI Captions | On/Off + Style + Edit | Always on by default |
| Remove Silences | On/Off | AssemblyAI silence timestamps → FFmpeg cut |
| AI Auto Zooms | On/Off | Keyframe-based scale animation in Remotion |
| AI Auto B-rolls | On/Off + Edit | Phase 2.2 |

### AI Tools Section
| Feature | Description | Model |
|---|---|---|
| Clean Audio | Noise removal + level normalization | FFmpeg `anlmdn` + `loudnorm` filters |
| Remove Bad Takes | Detect + mark stumbled/repeated phrases | AssemblyAI disfluency + `gpt-5.4-mini` to confirm |
| AI Auto Zooms | Dynamic zoom on high-energy words | `gpt-5.4-mini` finds key moments → Remotion `scale` keyframes |
| AI Hook Title | Generate viral intro title overlay | `gpt-5.4` creative |
| AI Auto Edit | Regenerate selected draft layers | Model router chooses nano/mini/full model per layer |

---

## Phase 5 — Trim & Text-Based Editing

### 5.1 Trim Video View
- Full-width waveform with in-point / out-point drag handles
- Visual shaded region = kept portion
- "Reset" to undo all trims
- "Remove Silences" button — applies AssemblyAI silence timestamps as cut points
- FFmpeg does actual cutting: `ffmpeg -i input.mp4 -ss {in} -to {out} -c copy output.mp4`
- Silence removal levels: Slower / Slow / Fast / Faster, previewing how many cuts and seconds will be removed before applying
- Never destructively overwrite the original upload

### 5.2 Text-Based Editing
- Transcript view supports deleting a sentence, word range, silence range, or bad-take marker
- Deleted transcript spans become non-destructive cut ranges used by Remotion preview and final FFmpeg render
- "Remove Bad Takes" marks repeated starts, long hesitations, and self-corrections for review before cutting
- User can restore any cut from an undo stack or a "Removed" drawer

### 5.3 Edit Actions
- Undo / Redo (Cmd+Z / Cmd+Shift+Z)
- Cut at playhead (scissors icon)
- Delete selected region
- Timeline zoom

---

## Phase 6 — AI Thumbnail Generator *(Later)*

- Extract top 5 candidate frames via FFmpeg (`fps=1/10` thumbnails)
- Send frames to **gpt-5.4** (vision) → ask which frame has clearest face + good framing
- Overlay title text using Remotion's image export (`renderStill`)
- Generate custom background with **gpt-image-1.5** if desired; use **gpt-image-1-mini** for cheap drafts
- Export as `~/vokk/data/exports/{project-id}/thumbnail.jpg`

Later Phase 6 additions:
- 2K/4K and 60fps export presets if local rendering performance is acceptable
- URL import for YouTube/Drive links if personal workflow needs it
- Long-form-to-shorts clipping only after the 2–3 minute explainer workflow is excellent
- Optional social copy generation: title, description, hashtags, and pinned comment ideas

---

## Tech Stack (Local-First)

| Layer | Technology | Notes |
|---|---|---|
| Frontend | Next.js 15 + TypeScript | App shell, routing, editor UI |
| Video Renderer | Remotion (React) | Caption + B-roll composition, local render |
| Styling | Tailwind CSS v4 | UI components |
| Transcription | AssemblyAI API | Universal-3 Pro for English accuracy; Universal-2 fallback for broad language coverage |
| AI (cheap structured tasks) | OpenAI `gpt-5.4-nano` | Caption cleanup, B-roll keywords, later local music mood classification |
| AI (balanced planning tasks) | OpenAI `gpt-5.4-mini` | Scene split, bad-take confirmation, auto-zoom moment selection |
| AI (quality tasks) | OpenAI `gpt-5.4` | Hook titles, creative copy, thumbnail frame judgment |
| Image generation | OpenAI `gpt-image-1.5` / `gpt-image-1-mini` | Final thumbnail backgrounds / draft thumbnails (Phase 6) |
| Audio processing | FFmpeg (fluent-ffmpeg) | Trim, audio mix, waveform, silence cuts |
| Job Queue | BullMQ | Async processing (transcription, B-roll, export) |
| Queue broker | Redis (Docker) | `docker run -d -p 6379:6379 redis:alpine` |
| Database | SQLite (better-sqlite3) | All project data, captions, scenes, overlays, cuts — simple local SQL migrations |
| File Storage | Local filesystem | `~/vokk/data/uploads/`, `~/vokk/data/exports/`, `~/vokk/data/cache/`, `~/vokk/data/music/`, `~/vokk/data/sfx/` |
| B-roll Video | Pexels Videos API | Primary stock video source, with custom screenshots/images as fallback |
| B-roll Images | Pexels Photos API | Primary stock image source, also used alongside custom uploads |
| Background Music | Local folder only | Later feature using files placed in `~/vokk/data/music/`; no online music API for v1 |
| Auth | None | Personal use only |
| Payments | None | Personal use only |

---

## SQLite Schema

```sql
-- Projects
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  title TEXT,
  status TEXT DEFAULT 'uploading', -- uploading | processing | ready | exporting | exported | error
  original_path TEXT,              -- ~/vokk/data/uploads/{id}/original.mp4
  export_path TEXT,                -- ~/vokk/data/exports/{id}/final.mp4
  duration_seconds REAL,
  aspect_ratio TEXT DEFAULT '9:16',
  export_preset TEXT DEFAULT 'shorts_1080p',
  auto_edit_preset TEXT DEFAULT 'clean_explainer',
  brand_kit_id TEXT,
  bg_music_path TEXT,
  bg_music_volume REAL DEFAULT 0.12,
  caption_style_id TEXT,
  caption_position_pct REAL DEFAULT 55,
  caption_font_size INTEGER DEFAULT 44,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Transcripts
CREATE TABLE transcripts (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  full_text TEXT,
  word_timestamps TEXT,  -- JSON: [{word, start, end, confidence}]
  language TEXT DEFAULT 'en'
);

-- Captions (chunks)
CREATE TABLE captions (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  chunk_index INTEGER,
  start_time REAL,
  end_time REAL,
  text TEXT,
  words TEXT,        -- JSON: [{word, start, end, highlight, emoji, line_break_after}]
  is_visible INTEGER DEFAULT 1,
  is_filler INTEGER DEFAULT 0,
  source TEXT DEFAULT 'transcript' -- transcript | ai | user
);

-- Caption Styles
CREATE TABLE caption_styles (
  id TEXT PRIMARY KEY,
  name TEXT,
  template_category TEXT,
  font_family TEXT,
  font_weight INTEGER DEFAULT 800,
  color_main TEXT,
  color_highlight TEXT,
  color_shadow TEXT,
  stroke_width REAL DEFAULT 0,
  background_type TEXT,  -- pill | shadow | outline | none
  text_case TEXT,        -- uppercase | title | lowercase
  animation TEXT,        -- pop | slide-up | fade | bounce
  safe_area_pct REAL DEFAULT 8,
  max_words_per_chunk INTEGER DEFAULT 5,
  max_lines INTEGER DEFAULT 3,
  emoji_mode INTEGER DEFAULT 0,
  is_builtin INTEGER DEFAULT 1
);

-- Scenes
CREATE TABLE scenes (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  scene_index INTEGER,
  start_time REAL,
  end_time REAL,
  summary TEXT,
  broll_keyword TEXT,
  broll_search_query TEXT,
  broll_asset_path TEXT,   -- local path or null
  broll_asset_type TEXT,   -- video | image | gif | none
  broll_layout TEXT DEFAULT 'rounded',  -- rounded | square | fullscreen
  broll_position_x REAL DEFAULT 50,
  broll_position_y REAL DEFAULT 50,
  broll_zoom TEXT DEFAULT 'none',
  broll_start_frame INTEGER DEFAULT 0,
  transition_in TEXT DEFAULT 'cut',
  transition_out TEXT DEFAULT 'cut',
  ai_confidence REAL,
  source TEXT DEFAULT 'ai'
);

-- Overlays (hook titles, manual text, images, GIFs, stickers, logos)
CREATE TABLE overlays (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  type TEXT,              -- hook_title | text | image | gif | sticker | logo
  start_time REAL,
  end_time REAL,
  text TEXT,
  asset_path TEXT,
  position_x REAL DEFAULT 50,
  position_y REAL DEFAULT 18,
  scale REAL DEFAULT 1,
  rotation REAL DEFAULT 0,
  animation TEXT DEFAULT 'pop',
  style_json TEXT,
  source TEXT DEFAULT 'ai' -- ai | user | brand
);

-- Non-destructive trim/cut ranges
CREATE TABLE cuts (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  start_time REAL,
  end_time REAL,
  reason TEXT,            -- silence | bad_take | manual | text_delete
  transcript_excerpt TEXT,
  is_applied INTEGER DEFAULT 0,
  source TEXT DEFAULT 'ai'
);

-- Zoom and camera keyframes
CREATE TABLE zoom_keyframes (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  start_time REAL,
  end_time REAL,
  scale_from REAL DEFAULT 1,
  scale_to REAL DEFAULT 1.06,
  position_x REAL DEFAULT 50,
  position_y REAL DEFAULT 50,
  source TEXT DEFAULT 'ai'
);

-- Brand Kit (personal reusable defaults)
CREATE TABLE brand_kits (
  id TEXT PRIMARY KEY,
  name TEXT,
  font_family TEXT,
  color_primary TEXT,
  color_highlight TEXT,
  logo_path TEXT,
  default_caption_style_id TEXT,
  default_export_preset TEXT DEFAULT 'shorts_1080p',
  settings_json TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Saved Assets (cache of downloaded B-rolls/images/GIFs/SFX)
CREATE TABLE saved_assets (
  id TEXT PRIMARY KEY,
  type TEXT,           -- video | image | gif | music | sfx
  source TEXT,         -- pexels | custom | bundled | local_music
  source_id TEXT,      -- Pexels asset ID or local file ID
  local_path TEXT,     -- ~/vokk/data/cache/{id}.mp4
  thumbnail_url TEXT,
  title TEXT,
  duration_seconds REAL,
  saved_at TEXT DEFAULT (datetime('now'))
);

-- Music Tracks
CREATE TABLE music_tracks (
  id TEXT PRIMARY KEY,
  title TEXT,
  artist TEXT,
  category TEXT,
  duration_seconds REAL,
  local_path TEXT,     -- ~/vokk/data/music/{id}.mp3
  source_url TEXT,     -- optional original download page for attribution/reference
  is_favorite INTEGER DEFAULT 0,
  is_bundled INTEGER DEFAULT 0   -- manually curated local library
);

-- Sound effect cue points
CREATE TABLE sound_effect_cues (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  start_time REAL,
  local_path TEXT,     -- ~/vokk/data/sfx/{id}.mp3 or cache path
  category TEXT,
  volume REAL DEFAULT 0.25,
  source TEXT DEFAULT 'preset'
);
```

---

## BullMQ Jobs

```
Queue: vokk-jobs (Redis localhost:6379)

Job: process_video
  1. Copy uploaded file → ~/vokk/data/uploads/{id}/original.mp4
  2. Extract audio (FFmpeg) → original_audio.aac
  3. Generate waveform PNG (FFmpeg showwavespic) → waveform.png
  4. Extract frame thumbnails (FFmpeg fps=1/5) → frames/
  5. Transcribe (AssemblyAI Universal-3 Pro; Universal-2 fallback) → store in DB
  6. Chunk transcript into captions + emphasis metadata → store in DB
  7. Detect silences and likely bad takes → store suggested cuts
  8. Generate hook title overlay (`gpt-5.4`) → store overlays
  9. Segment scenes (`gpt-5.4-mini`) → store in DB
  10. Generate B-roll queries (`gpt-5.4-nano`) → store scene metadata
  11. Fetch B-roll/media per scene (Pexels API + custom library fallback) → download + store in DB
  12. Generate zoom keyframes and transitions (`gpt-5.4-mini`) → store editable layers
  13. If local music files exist, optionally suggest a BG music track + optional SFX cues → update project
  14. Set project status = "ready" → trigger UI refresh via SSE

Job: render_export
  1. Load project + captions + scenes + overlays + cuts + zooms + audio from DB
  2. Build cut-aware Remotion input props from non-destructive cuts
  3. Run Remotion local render (renderMedia)
  4. Mix final voice/music/SFX audio and normalize loudness
  5. Output → ~/vokk/data/exports/{id}/final.mp4
  6. Update project.export_path in DB
  7. Notify frontend
```

---

## API Routes (Next.js App Router)

```
POST   /api/projects/create            → Create project record + get upload path
POST   /api/projects/:id/upload        → Receive file, save locally, queue job
GET    /api/projects/:id/status        → Poll processing status (SSE stream)
POST   /api/projects/:id/auto-edit     → Regenerate selected AI draft layers
GET    /api/projects/:id/transcript    → Get word timestamps + chunks
PATCH  /api/projects/:id/captions      → Save caption edits
PATCH  /api/projects/:id/captions/:cid → Update individual caption chunk
GET    /api/projects/:id/scenes        → Get scene list with B-roll info
PATCH  /api/projects/:id/scenes/:sid   → Update scene B-roll asset/settings
POST   /api/projects/:id/broll/auto    → Trigger AI auto B-roll for all scenes
GET    /api/projects/:id/overlays      → Get hook/text/image/GIF overlays
PATCH  /api/projects/:id/overlays/:oid → Update overlay text/style/timing
GET    /api/projects/:id/cuts          → Get suggested/applied trim cuts
PATCH  /api/projects/:id/cuts/:cutId   → Apply, restore, or edit a cut
GET    /api/projects/:id/brand-kit     → Get current local brand kit
PATCH  /api/projects/:id/brand-kit     → Save fonts/colors/logo/default style
GET    /api/assets/broll               → Search Pexels videos (?q=&orientation=)
GET    /api/assets/images              → Search Pexels photos (?q=)
GET    /api/assets/music               → List local music library (?category=)
GET    /api/assets/sfx                 → Get bundled sound effects
POST   /api/assets/upload              → Upload custom image/video/GIF/audio to local cache
POST   /api/projects/:id/export        → Queue render job
GET    /api/projects/:id/export/status → Poll render progress
```

---

## Folder Structure

```
vokk/
├── apps/
│   └── web/                              # Next.js app
│       ├── app/
│       │   ├── page.tsx                  # Project list / dashboard
│       │   ├── new/
│       │   │   └── page.tsx              # Create project + style preset
│       │   ├── editor/
│       │   │   └── [id]/
│       │   │       └── page.tsx          # Main editor
│       │   └── api/                      # API routes (see above)
│       ├── components/
│       │   ├── editor/
│       │   │   ├── EditorShell.tsx       # Two-panel layout
│       │   │   ├── LeftPanel.tsx         # Tab container
│       │   │   ├── RightPanel.tsx        # Preview + controls
│       │   │   ├── DraftChecklist.tsx    # One-click draft status
│       │   │   ├── Timeline.tsx          # Bottom waveform
│       │   │   ├── CaptionEditor.tsx     # Editable caption list
│       │   │   ├── CaptionStylePicker.tsx
│       │   │   ├── SceneList.tsx
│       │   │   ├── BrollPicker.tsx       # 3-tab asset picker
│       │   │   ├── MusicPicker.tsx
│       │   │   ├── BrandKitPanel.tsx
│       │   │   ├── HookTitleEditor.tsx
│       │   │   └── AIToolsPanel.tsx
│       │   └── remotion/
│       │       ├── VideoComposition.tsx  # Root Remotion composition
│       │       ├── CaptionOverlay.tsx    # Word-level karaoke
│       │       ├── BrollLayer.tsx        # B-roll overlay
│       │       ├── OverlayLayer.tsx      # Hook titles, stickers, GIFs, logos
│       │       ├── ZoomLayer.tsx         # Camera keyframes
│       │       ├── TransitionLayer.tsx
│       │       ├── MusicLayer.tsx
│       │       └── SfxLayer.tsx
│       └── lib/
│           ├── db.ts                     # better-sqlite3 client
│           ├── assemblyai.ts
│           ├── openai.ts                 # All OpenAI calls (model routing)
│           ├── pexels.ts
│           ├── autoEdit.ts               # Draft orchestration and regeneration
│           ├── ffmpeg.ts
│           └── files.ts                 # Local file path helpers
│
├── apps/
│   └── worker/                          # BullMQ worker process
│       ├── jobs/
│       │   ├── processVideo.ts
│       │   └── renderExport.ts
│       └── index.ts                     # Worker entry point
│
├── packages/
│   └── shared/
│       ├── types.ts                     # Shared TS types
│       └── constants.ts
│
└── data/                               # Gitignored local data
    ├── vokk.db                         # SQLite database
    ├── uploads/                        # Raw + processed video files
    ├── exports/                        # Final rendered MP4s
    ├── cache/                          # Downloaded B-roll clips
    ├── music/                          # Bundled royalty-free tracks
    ├── sfx/                            # Bundled sound effects
    └── brand/                          # Local logos/templates
```

---

## Environment Variables (.env.local)

```env
# OpenAI
OPENAI_API_KEY=sk-...

# AssemblyAI
ASSEMBLYAI_API_KEY=...

# Pexels
PEXELS_API_KEY=...

# Redis (Docker local)
REDIS_URL=redis://localhost:6379

# Local file storage base path
VOKK_DATA_DIR=/Users/yourname/vokk/data

# Remotion
REMOTION_CONCURRENCY=4
```

---

## Phase Delivery Order

| Phase | Features | Priority |
|---|---|---|
| **Phase 1** | Project creation → Upload → Transcribe → Captions → Style Picker → Caption Edit → Preview → Export | 🔴 Build first |
| **Phase 2** | One-click Auto Edit: scene segmentation → hook title → AI B-roll → auto zooms/transitions → draft checklist | 🔴 Core Submagic-like feature |
| **Phase 3** | Clean Audio → local music picker later → BG mix/ducking later → SFX cues → Volume control | 🟡 Important polish |
| **Phase 4** | Text-based trim: Remove Silences, Remove Bad Takes, word/sentence cuts, undo/restore | 🟡 Editing speed |
| **Phase 5** | Brand Kit, saved assets, advanced B-roll controls, export presets, manual timeline polish | 🟢 Nice to have |
| **Phase 6** | AI Thumbnail (`gpt-5.4` vision + `gpt-image-1.5`), 2K/4K/60fps, URL import, social copy | 🟢 Later |

---

## Out of Scope (Personal Use v1)

- Authentication / user accounts
- Payments / subscriptions
- AWS S3 / cloud storage
- Video longer than 3 minutes
- Real-time collaboration
- AI-generated video clips (Pexels stock clips and custom assets cover this well enough)
- Social publishing / scheduling / analytics
- Public API / webhooks / client portals
- Long-form-to-shorts batch clipping
- 4K/60fps as the default export target
- Eye contact correction (needs third-party API, add in v2)
- Mobile / native app
- Translation / dubbing

---

*Product: VOKK | Last updated: April 2026 | For personal use on macOS*
