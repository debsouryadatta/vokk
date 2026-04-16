# VOKK

Autonomous short-form video editor: upload a raw clip, choose the style and export rules, then get an editable draft with captions, B-roll, cuts, music, and brand defaults applied.

## Quick Start

1. Make sure Docker or OrbStack is running.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Add real API keys to `.env.local` when you want real transcription, AI hooks, and Pexels search:

   ```env
   ASSEMBLYAI_API_KEY=...
   OPENAI_API_KEY=...
   PEXELS_API_KEY=...
   ```

4. Start Redis, the Next.js app, and the worker:

   ```bash
   npm run dev
   ```

5. Open:

   ```text
   http://localhost:3000
   ```

## Local Services

- Web app: `http://localhost:3000`
- Worker: BullMQ process started by `npm run dev`
- Redis: Docker container `vokk-redis`, exposed on `localhost:6380` via `VOKK_REDIS_URL`
- SQLite: `data/vokk.db`
- Uploads: `data/uploads/{project-id}/`
- Exports: `data/exports/{project-id}/`
- Worker render origin: `VOKK_WEB_ORIGIN`, defaulting to `http://localhost:3000`

The worker has a no-key fallback path: it still extracts duration, waveform, thumbnails, placeholder captions, scenes, and a draft overlay so VOKK can be tested before API keys are configured.
