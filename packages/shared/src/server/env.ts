import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

let loaded = false;
let cachedRoot: string | null = null;

export function getRepoRoot(start = process.cwd()) {
  if (cachedRoot) return cachedRoot;

  let current = start;
  while (true) {
    if (
      fs.existsSync(path.join(current, "vokk-build-plan.md")) ||
      fs.existsSync(path.join(current, "docker-compose.yml"))
    ) {
      cachedRoot = current;
      return current;
    }

    const parent = path.dirname(current);
    if (parent === current) {
      cachedRoot = start;
      return start;
    }
    current = parent;
  }
}

export function loadEnv() {
  if (loaded) return;

  const root = getRepoRoot();
  dotenv.config({ path: path.join(root, ".env.local"), override: false });
  dotenv.config({ path: path.join(root, ".env"), override: false });
  loaded = true;
}

export function env(name: string, fallback = "") {
  loadEnv();
  return process.env[name] || fallback;
}
