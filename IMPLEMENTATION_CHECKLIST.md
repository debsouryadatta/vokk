# VOKK Implementation Checklist

Status key:
- [x] Done
- [~] Partially done / scaffolded
- [ ] Not started

## Current Working Slice

- [x] Monorepo scaffold with `apps/web`, `apps/worker`, and `packages/shared`
- [x] Next.js app shell with dashboard, create flow, and editor route
- [x] Local Docker Redis container named `vokk-redis` on `localhost:6380`
- [x] SQLite database schema and seed data
- [x] Local file storage directories for uploads, exports, cache, music, brand, and SFX
- [x] BullMQ queue helpers and worker process
- [x] Video upload API and browser drag/drop upload flow
- [x] Worker `process_video` job
- [x] FFmpeg duration probe
- [x] FFmpeg waveform generation
- [x] FFmpeg audio extraction
- [x] FFmpeg frame thumbnail extraction
- [x] AssemblyAI transcription adapter
- [x] No-key fallback transcript/caption draft for local testing
- [x] Caption chunk generation with filler/highlight metadata
- [x] Caption styles seeded with 38 creator/trending presets
- [x] Editor two-panel layout
- [x] Draft readiness checklist
- [x] Caption style picker
- [x] Editable caption rows
- [x] Scene list from generated draft layers
- [x] Suggested silence cuts list
- [x] Local music library scan from bundled `data/music`
- [x] Remotion preview player with captions, hook overlay, safe guides, and zoom keyframes
- [x] Local media streaming API with byte-range support
- [x] Export API and worker `render_export` job
- [x] Remotion-first local export
- [x] FFmpeg fallback export
- [x] Quick-start README
- [x] `.env.example` with local defaults
- [x] `VOKK_REDIS_URL` override so VOKK avoids an existing Redis on `6379`

## Verified

- [x] `npm install`
- [x] `docker compose up -d redis`
- [x] `npm run typecheck`
- [x] `npm --workspace @vokk/web run build`
- [x] Web server responds at `http://localhost:3000`
- [x] Music API returns the 30 bundled starter tracks
- [x] Local smoke test: create project -> upload -> process -> ready
- [x] Local smoke test: export -> exported
- [x] Smoke-test files cleaned from `data/uploads`, `data/exports`, and `data/cache`

## Phase 1 Remaining

- [x] Persist caption style changes from the picker
- [x] Show canvas/export dimensions in the editor preview
- [x] Change canvas size after project creation: 9:16, 1:1, and 16:9
- [x] Add expanded platform canvas presets with exact pixel dimensions
- [x] Make unfinished timeline trim controls visibly disabled until wired
- [x] Add caption position slider
- [ ] Add caption font-size slider
- [x] Drag caption in preview to set global caption position
- [ ] Add per-word highlight/unhighlight controls
- [ ] Add per-word emoji control
- [ ] Add per-word forced line break control
- [ ] Add `+` button to insert manual caption chunks
- [ ] Add merge-with-next caption action
- [ ] Add hide/show caption persistence polish in the UI
- [ ] Add upload duration validation before queueing, not only inside the worker
- [ ] Add upload/processing progress details from the worker
- [ ] Add export progress details from the worker
- [ ] Add "Open in Finder" after export
- [ ] Render applied non-destructive cuts in preview/export
- [ ] Add undo/redo state for timeline edits
- [ ] Add cut/delete selection tools on the waveform

## Caption Style Upgrade

- [x] Add separate tracking for Submagic-style caption presets
- [x] Add caption style categories: All, New, Trend, Emoji, Premium, Speakers
- [x] Add richer style metadata beyond font changes
- [x] Add mixed-script/cursive accent support
- [x] Add boxed-word caption support
- [x] Add badge/label caption support
- [x] Add underline/accent caption support
- [x] Add spotlight/glow caption support
- [x] Expand built-in caption presets from 12 to 38
- [x] Update the picker UI to show category tabs
- [x] Update preset tiles to preview actual caption layout behavior
- [x] Polish preset gallery tiles so previews stay readable instead of clipped
- [x] Persist selected caption style to the project
- [x] Render richer caption styles in the Remotion preview/export composition
- [x] Keep caption highlight colors on the currently spoken word only
- [x] Normalize caption word spacing across inline, pill, outline, and boxed styles
- [ ] Add searchable caption style picker
- [ ] Add favorites/recent caption styles
- [ ] Add style intensity controls per preset
- [ ] Add per-style animation differences that are more visible in preview
- [ ] Add caption timing presets: fast cuts, standard, relaxed, word-by-word
- [ ] Add premium/locked visual treatment only if we later need gated presets

## Phase 2 Remaining: Auto Edit, Scenes, And B-Roll

- [~] AI hook title adapter
- [~] AI scene segmentation adapter
- [~] Auto zoom keyframe generation scaffold
- [ ] Auto-edit regeneration endpoint
- [ ] Regenerate all layers
- [ ] Regenerate only B-roll
- [ ] Regenerate only hook
- [ ] Regenerate only zooms
- [ ] Draft checklist B-roll coverage warnings with real assets
- [ ] Pexels Videos API adapter
- [ ] Pexels Photos API adapter
- [ ] Auto B-roll placement per scene
- [ ] Download chosen B-roll clips locally
- [ ] Inject B-roll layer into Remotion composition
- [ ] B-roll asset picker
- [ ] B-roll search filters
- [ ] B-roll preview mini-player
- [ ] Apply/swap B-roll per scene
- [ ] Custom image/video upload for scene assets
- [ ] Saved assets table UI
- [ ] Manual B-roll insertion between scenes
- [ ] B-roll edit controls: layout, timing, position, zoom, transition
- [ ] Hook title editor
- [ ] Hook title style controls
- [ ] Transition keyframes in Remotion

## Phase 3 Remaining: Audio And Music

- [~] Local bundled music library is visible in the editor
- [x] Music picker panel
- [x] Apply/remove background music
- [x] Background music volume slider
- [x] Remotion preview/export background music layer
- [x] FFmpeg voice/music mix
- [ ] Music ducking under speech
- [ ] Clean audio action with `loudnorm` and `highpass`
- [ ] Optional noise reduction with `anlmdn`
- [ ] Before/after clean-audio toggle
- [ ] SFX local library
- [ ] SFX cue editor
- [ ] SFX rendering in export
- [ ] Music/SFX credits export from `data/music/CREDITS.md`

## Phase 4 Remaining: Trim And Text Editing

- [~] Suggested silence cuts are stored and listed
- [ ] Full trim view with in/out handles
- [ ] Apply silence cuts after user approval
- [ ] Restore applied cuts
- [ ] Delete sentence from transcript
- [ ] Delete word range from transcript
- [ ] Delete silence range from waveform
- [ ] Bad-take detection
- [ ] Bad-take review markers
- [ ] Removed-spans drawer
- [ ] Cut-aware Remotion preview
- [ ] Cut-aware final export

## Phase 5 Remaining: Brand And Templates

- [~] Default local brand kit is seeded
- [ ] Brand kit editor for fonts
- [ ] Brand kit editor for colors
- [ ] Brand kit logo upload
- [ ] Persist default caption style
- [ ] Persist safe-area preferences
- [ ] Persist default export preset
- [ ] Saved assets browser
- [ ] Advanced export preset controls
- [ ] Manual timeline polish controls

## Phase 6 Remaining: Thumbnail And Later Polish

- [ ] Extract candidate thumbnail frames
- [ ] GPT vision frame selection
- [ ] Thumbnail text overlay
- [ ] Remotion still export for thumbnail
- [ ] Optional generated thumbnail background
- [ ] Social copy generation
- [ ] 2K/4K export presets
- [ ] 60fps export option
- [ ] URL import
- [ ] Long-form-to-shorts clipping

## Operational Notes

- [x] Current dev command: `npm run dev`
- [x] Current web URL: `http://localhost:3000`
- [x] Current Redis URL: `redis://localhost:6380`
- [x] Current SQLite path: `data/vokk.db`
- [ ] Real-world test with an actual talking-head clip
- [ ] Confirm AssemblyAI model/options after first real transcript quality check
- [ ] Confirm OpenAI hook/scene output quality after first real transcript quality check
- [ ] Confirm Remotion export speed on a 2-3 minute clip
