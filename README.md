# VOKK

**AI video autopilot for turning raw footage into production-ready viral-style clips.**

VOKK takes a raw talking-head video and lets AI handle the full edit from start to finish. Creators drop in footage and VOKK builds the production-ready clip: captions, scene pacing, B-roll, transitions, filters, music, trims, thumbnails, canvas presets, and export settings.

It is not a locked black-box render. Every AI-generated layer stays editable, so creators can swap any B-roll, change caption styles, rewrite caption chunks, tune transitions, adjust filters, change music, cut segments, and override anything that does not match their taste.

![VOKK — AI video autopilot setup](assets/vokk.png)

## Why This Exists

Most video tools either stop at captions or hide the actual edit inside a black-box export. VOKK is different: it uses AI to assemble the whole edit from raw footage to final clip, while still treating that edit as a real project timeline made of captions, scenes, B-roll, cuts, zooms, transitions, filters, music, and render settings.

The goal is simple: upload once, let the edit build itself, then only step in where your taste matters.

## What It Can Do

- Upload MP4, MOV, or WebM clips and let AI create the complete first cut
- Generate transcript-based captions with word timing, highlights, and editable chunks
- Pick from 38 built-in caption styles inspired by modern Shorts/Reels editing
- Split the video into AI-planned scenes with pacing, zooms, filters, and transitions
- Automatically search and apply Pexels B-roll for relevant scenes
- Upload custom images/videos when the AI pick is not right
- Swap B-roll, change caption styles, tune transitions, adjust filters, and override any individual segment
- Review the draft with an auto-checklist and regenerate selected layers only
- Add background music from a bundled 30-track library
- Create non-destructive cut ranges and render cut-aware previews
- Preview the final edit with Remotion Player
- Export MP4 with Remotion, plus an FFmpeg fallback path

## Stack

| Layer | Tech |
| --- | --- |
| App | Next.js 15, React 19, TypeScript |
| Video | Remotion Player, Remotion Renderer, FFmpeg |
| AI | OpenAI, AssemblyAI, Pexels |
| Jobs | BullMQ, Redis |
| Storage | SQLite, filesystem |
| Structure | TypeScript monorepo with `apps/web`, `apps/worker`, and `packages/shared` |

## Architecture

```text
Raw video
  -> upload API
  -> BullMQ worker
  -> FFmpeg audio, frames, waveform
  -> AssemblyAI transcript
  -> AI captions, scenes, cuts, zooms, B-roll, filters, transitions, music
  -> editable Remotion preview
  -> production-ready MP4 export
```

## Project Shape

```text
apps/web       Next.js editor, API routes, Remotion preview
apps/worker    BullMQ jobs for processing and rendering
packages/shared
               shared types, constants, SQLite, AI, FFmpeg, queue helpers
data           uploads, exports, SQLite database, music, cache
```

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

The dev command starts Redis through Docker, then runs the web app and worker together.

Optional API keys unlock the full autopilot:

```env
OPENAI_API_KEY=
ASSEMBLYAI_API_KEY=
PEXELS_API_KEY=
```

Without keys, VOKK still supports upload, fallback caption drafts, editor preview, and export flow.

## Status

VOKK is a personal-use prototype with a working end-to-end AI editing pipeline. The core experience is already in place: upload, process, edit, review, regenerate layers, preview, and export.
