import { spawn } from "node:child_process";
import process from "node:process";

/**
 * Runs both halves of VOKK for development: the local API server (tsx watch)
 * and the Vite dev server that proxies `/api` to it. Either one exiting takes
 * the whole dev session down, so a crash is never silent.
 */

const children = [];
let shuttingDown = false;

// `npm run dev -- --lan` (or `npm run dev:lan`) exposes both servers on the
// local network instead of loopback only.
const lan = process.argv.includes("--lan");
if (lan) process.env.VOKK_HOST = process.env.VOKK_HOST ?? "0.0.0.0";

function run(name, command, args) {
  // Own process group per child, so Ctrl+C takes down watchers and their
  // grandchildren instead of orphaning a server that still holds the port.
  const child = spawn(command, args, {
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
    env: { ...process.env, FORCE_COLOR: "1", VOKK_DEV: "1" }
  });
  const prefix = `[${name}] `;
  const write = (stream) => (chunk) => {
    for (const line of String(chunk).split("\n")) {
      if (line.trim()) stream.write(prefix + line + "\n");
    }
  };
  child.stdout.on("data", write(process.stdout));
  child.stderr.on("data", write(process.stderr));
  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    process.stderr.write(`${prefix}exited (${signal ?? code}). Stopping VOKK dev.\n`);
    shutdown(code ?? 1);
  });
  children.push(child);
  return child;
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.killed || child.exitCode !== null) continue;
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  }
  setTimeout(() => process.exit(code), 600).unref();
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => shutdown(0));
}

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
run("api", npx, ["tsx", "watch", "src/server/index.ts", ...(lan ? ["--lan"] : [])]);
run("web", npx, ["vite"]);
