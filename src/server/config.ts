/**
 * Global project config — committed defaults, not secrets.
 * API keys (OpenAI, AssemblyAI, Pexels) are collected in the UI and stored in
 * the local SQLite database, never in this file.
 *
 * Everything VOKK writes (SQLite, imports, exports, music, logs) lives inside
 * the project directory so the app never touches the wider filesystem. Tests
 * may inject a temporary VOKK_HOME; that is still a folder inside the project.
 */
export type VokkServerConfig = {
  /** Data-directory name, resolved against the project root. */
  homeDirName: string;
  /** Absolute data-directory override. null = `<projectRoot>/<homeDirName>`. */
  homePath: string | null;
  /** Port the local Express API listens on. */
  apiPort: number;
  /** Port the Vite dev server listens on. */
  devPort: number;
  /** Interface both servers bind to — loopback only. */
  host: string;
  /** OpenAI model used for AI edit planning. */
  openAiModel: string;
};

export const vokkConfig: VokkServerConfig = {
  homeDirName: ".vokk",
  homePath: null,
  apiPort: 5180,
  devPort: 5173,
  host: "127.0.0.1",
  openAiModel: "gpt-4.1-mini"
};
