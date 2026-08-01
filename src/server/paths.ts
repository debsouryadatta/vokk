import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vokkConfig } from "../shared/config";

/** Directory holding the server sources (`<projectRoot>/src/server`). */
export const serverDir = path.dirname(fileURLToPath(import.meta.url));

/** Root of this checkout — every path VOKK writes stays underneath it. */
export const projectRoot = findProjectRoot(serverDir);

/**
 * The app's local data home. Defaults to `<projectRoot>/.vokk`; tests override
 * it with VOKK_HOME, which must still resolve inside the project.
 */
export function resolveVokkHome() {
  const override = process.env.VOKK_HOME?.trim();
  if (override) return assertInsideProject(path.resolve(projectRoot, override));
  if (vokkConfig.homePath) return assertInsideProject(path.resolve(projectRoot, vokkConfig.homePath));
  return path.join(projectRoot, vokkConfig.homeDirName);
}

function assertInsideProject(candidate: string) {
  const root = path.resolve(projectRoot);
  if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
    throw new Error("VOKK_HOME must point inside the project directory.");
  }
  return candidate;
}

function findProjectRoot(start: string) {
  let current = path.resolve(start);
  for (let depth = 0; depth < 10; depth += 1) {
    const packagePath = path.join(current, "package.json");
    if (fs.existsSync(packagePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(packagePath, "utf8")) as { name?: string };
        if (parsed.name === "vokk") return current;
      } catch {
        // Keep walking.
      }
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(start, "..", "..");
}
