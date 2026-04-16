# VOKK

VOKK is an AI video autopilot for short-form content. It turns a raw talking-head clip into an editable social cut with captions, scene pacing, B-roll, music, thumbnails, and export presets already prepared.

## Tech Stack

- TypeScript monorepo with `apps/web`, `apps/worker`, and `packages/shared`
- Next.js 15, React 19, and Remotion Player for the editor preview
- Remotion Renderer and FFmpeg for local video export
- BullMQ with Redis for background video jobs
- SQLite with `better-sqlite3` for local project data
- AssemblyAI, OpenAI, and Pexels adapters for transcription, AI planning, and stock assets

## Implemented Snapshot

- Upload flow, project dashboard, editor workspace, and local media streaming
- Transcript-based captions with editable chunks and 38 built-in caption styles
- AI scene mapping, smart B-roll placement, Pexels search, and custom asset upload
- Auto-review with multi-select regenerate actions for captions, B-roll, pacing, music, and thumbnail
- Remotion preview/export with captions, overlays, zooms, transitions, filters, B-roll, and music
- Local music library, canvas presets, thumbnail frame selection, and export fallback path
