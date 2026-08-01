# VOKK — architecture

VOKK is a **local-first website**: a React single-page app in the browser, talking
over HTTP to a Node/Express server that runs on the same machine. Every file it
touches — the SQLite database, imported videos, B-roll, music, renders, logs —
lives inside this project directory. Nothing is uploaded anywhere except the two
optional third-party APIs described below, and only when you supply a key.

```
browser (React + Tailwind + shadcn/ui)
   │  fetch("/api/…")  — same origin, proxied by Vite in dev
   ▼
Express API  (127.0.0.1 by default; 0.0.0.0 with --lan)
   ├── SQLite (node:sqlite)      project, captions, cuts, B-roll, settings
   ├── filesystem                originals, assets, exports, music, logs
   ├── Remotion + FFmpeg         local rendering
   ├── OpenAI                    AI edit planning
   ├── AssemblyAI                caption transcription
   └── Pexels                    stock B-roll search
```

## Layout

| Path | What lives there |
| --- | --- |
| `src/client` | React app (Vite root). `src/client/src/lib/api.ts` is the only place that speaks HTTP. |
| `src/server` | Express app, SQLite store, media streaming, jobs, provider clients. |
| `src/core` | Pure types, presets, caption styles, cut math — shared by both sides. |
| `src/shared` | API contract (`api.ts`), app config (`config.ts`), shared error type. |
| `src/remotion` | The Remotion composition used to render exports. |
| `build/vokk-home` | Seed data (bundled royalty-free music) copied into `.vokk/` on first run. |
| `scripts/tests` | API and browser end-to-end suites. |
| `.vokk/` | Local data home — created on first run, git-ignored. |

## Local data home

`.vokk/` inside the project holds everything:

```
.vokk/
  db/vokk.sqlite      projects, captions, scenes, cuts, B-roll, API keys
  projects/<id>/      original video, generated thumbnail, B-roll assets
  exports/            finished MP4 renders
  music/              bundled music library (seeded from build/vokk-home)
  tmp/uploads/        browser uploads waiting to be turned into a project
  cache/, logs/, backups/
```

Override it with `VOKK_HOME` (used by the tests) — it must still resolve inside
the project, which `src/server/paths.ts` enforces.

## Request flow

- **Import** — the browser picks a file, streams it to `POST /api/uploads?kind=video`,
  and the server parks it in `tmp/uploads`. Only paths that came from that
  endpoint (or a file in `.vokk/samples`) may become a project, so the API can
  never be told to import `/etc/passwd`.
- **Media playback** — files are never addressed by path from the browser. Each
  file is registered and served as an opaque `/api/media/<token>` URL with HTTP
  Range support, which is what makes seeking work in `<video>`.
- **Long jobs** — export, transcription and AI planning return a `jobId`
  immediately; the client polls `GET /api/jobs/:jobId`. `src/client/src/lib/api.ts`
  hides that behind a normal promise, so components just `await`.
- **Undo/redo** — the server snapshots the editable rows before each mutation and
  keeps per-project undo/redo stacks in memory (`Cmd/Ctrl+Z`).

## Security posture

By default the API is a loopback service, and it defends against the browser
being pointed at it by someone else:

- binds to `127.0.0.1` only;
- rejects requests whose `Host` is not a loopback name (DNS rebinding);
- rejects `Origin`s outside the app's own ports;
- validates every id, string, number and enum before it reaches SQLite or the
  filesystem (`src/server/validate.ts`);
- confines every write to `.vokk/` (`assertInsideVokk`);
- serves the built app with a strict Content-Security-Policy.

API keys are stored in the local SQLite `settings` table and never sent to the
browser — status endpoints only return a masked form.

### Opening it to the local network

`npm run dev:lan` / `npm run start:lan` (or `VOKK_HOST=0.0.0.0`) binds to every
interface so you can edit from a phone or a second machine. The startup banner
prints the reachable addresses.

In this mode the guards widen rather than disappear: the app also answers to IP
literals, this machine's hostname and `*.local`, on its own ports — but still
never to an arbitrary domain, which is what DNS rebinding needs.

**There is no authentication.** Anyone who can reach the port can read, edit,
export and delete projects, and upload files into `.vokk/`. Use it on a network
you trust, and keep the default loopback binding otherwise.

## Third-party APIs (all optional, all bring-your-own-key)

| Provider | Used for | Where |
| --- | --- | --- |
| OpenAI | AI edit plan (model in `vokkConfig.openAiModel`) | `src/server/openai.ts` |
| AssemblyAI | word-level caption transcription | `src/server/assemblyai.ts` |
| Pexels | stock video/image B-roll | `src/server/pexels.ts` |

Only text and timings go to OpenAI. Audio goes to AssemblyAI only when you run
auto-captions. With no keys configured, everything else still works.

## Commands

```bash
npm run dev       # API (tsx watch) + Vite dev server → http://localhost:5173
npm run dev:lan   # same, reachable from other devices on your network
npm run build     # build the client into dist/client
npm start         # build, then serve API + client from http://localhost:5180
npm run start:lan # same, bound to 0.0.0.0
npm run typecheck
```

Ports and the OpenAI model live in `src/shared/config.ts`; `VOKK_PORT`,
`VOKK_HOST` and `VOKK_HOME` override at runtime.
