# VOKK

VOKK is a local-first editor that turns talking-head footage into polished short videos. It runs on your machine and keeps projects, media, settings, and exports inside `.vokk/`.

## What it does

- Imports MP4, MOV, and WebM video
- Generates editable, word-timed captions
- Uses AI to plan pacing, cuts, B-roll, and music
- Finds Pexels B-roll or accepts local assets
- Previews non-destructive edits in the browser
- Exports MP4 with Remotion and FFmpeg

OpenAI, AssemblyAI, and Pexels are optional and use your own API keys.

## Architecture

```mermaid
flowchart LR
    UI[React + Vite editor] -->|HTTP /api| API[Express server]
    API --> DB[(SQLite)]
    API --> Files[Local files]
    API --> Render[Remotion + FFmpeg]
    API -. optional .-> Providers[OpenAI / AssemblyAI / Pexels]
    DB & Files --> Home[.vokk/]
```

| Path | Purpose |
| --- | --- |
| `src/client` | Browser editor; `src/lib/api.ts` is its HTTP boundary |
| `src/server` | API, jobs, storage, media, validation, and provider clients |
| `src/server/remotion` | Final video composition and rendering |
| `src/shared` | Shared types, presets, and preview/export calculations |
| `src/assets` | Fonts used by previews and exports |
| `.vokk` | Local database, projects, assets, exports, music, logs, and backups |

### How it works

| Flow | What happens |
| --- | --- |
| Import | The client uploads video to `.vokk/tmp`; the server creates a project from that safe local file |
| Playback | The server exposes opaque media URLs with HTTP Range support—never raw file paths |
| Editing | Changes are stored in SQLite; cuts and effects remain non-destructive |
| Long tasks | Transcription, AI planning, and export run as jobs that the client polls |
| Export | Remotion builds the composition and FFmpeg writes the final MP4 locally |

The server binds to `127.0.0.1` by default, validates requests and paths, restricts browser origins/hosts, and keeps writes inside `.vokk/`. API keys are stored in local SQLite and only masked status is returned to the browser.

LAN mode binds to `0.0.0.0` and has **no authentication**. Use it only on a trusted network.

## Run locally

Requires Node.js 22+ and npm.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API and Vite client |
| `npm run dev:lan` | Start development mode on the local network |
| `npm start` | Build and serve at `http://localhost:5180` |
| `npm run start:lan` | Build and serve on the local network |
| `npm run typecheck` | Check TypeScript |
| `npm run build` | Build the client |

## Configuration and data

API keys are entered in the UI—do not put them in `.env`. To override ports, host, or the data directory, copy the example file:

```bash
cp .env.example .env
```

`.vokk/` is created automatically and ignored by Git. Back it up before removing it; deleting it removes all local VOKK data.
