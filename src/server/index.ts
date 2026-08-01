import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp, isLanBind, originsForPorts } from "./app";
import { LocalLogger } from "./logger";
import { LocalStore } from "./localStore";
import { projectRoot } from "./paths";
import { vokkConfig } from "../shared/config";

/**
 * VOKK's local API server. It owns the SQLite database, the media files under
 * `.vokk/`, and every job (render, transcription, AI planning). The React app
 * is the only client and talks to it over HTTP.
 *
 * It binds to loopback by default. `VOKK_HOST=0.0.0.0` opens it to the local
 * network — convenient for editing from a phone or a second machine, but the
 * API has no authentication, so only do that on a network you trust.
 */

const port = Number(process.env.VOKK_PORT ?? vokkConfig.apiPort);
// `--lan` is the cross-platform way to ask for 0.0.0.0 without setting env vars.
const host = process.env.VOKK_HOST ?? (process.argv.includes("--lan") ? "0.0.0.0" : vokkConfig.host);
const lanMode = isLanBind(host);
const clientDir = path.join(projectRoot, "dist", "client");
const servesClient = fs.existsSync(path.join(clientDir, "index.html"));
const underDevScript = process.env.VOKK_DEV === "1";
const appPort = underDevScript || !servesClient ? vokkConfig.devPort : port;

const store = new LocalStore();
const logger = new LocalLogger(store.settings.vokkHome);
const { app, shutdown } = createApp({
  store,
  logger,
  clientDir: servesClient ? clientDir : null,
  allowedOrigins: originsForPorts(port, vokkConfig.devPort, vokkConfig.apiPort),
  lanMode,
  ports: [port, vokkConfig.devPort, vokkConfig.apiPort]
});

const server = app.listen(port, host, () => {
  logger.info("server.ready", { vokkHome: store.settings.vokkHome, port, host, lanMode });
  console.log(`VOKK API listening on http://${host}:${port}`);
  console.log(`VOKK home: ${store.settings.vokkHome}`);
  console.log(`Open the app at   http://localhost:${appPort}`);
  if (lanMode) {
    for (const address of lanAddresses()) {
      console.log(`  on this network  http://${address}:${appPort}`);
    }
    console.log("⚠ VOKK has no login — anyone on this network can edit and delete your projects.");
  }
});

// Renders and uploads stream for minutes; only the header phase gets a deadline.
server.headersTimeout = 60_000;
server.requestTimeout = 0;

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((entry) => entry && entry.family === "IPv4" && !entry.internal)
    .map((entry) => entry!.address);
}

let closing = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    logger.info("server.shutdown", { signal });
    shutdown();
    server.close(() => {
      store.close();
      process.exit(0);
    });
    // Idle keep-alive sockets would otherwise hold the port for seconds.
    server.closeAllConnections();
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
