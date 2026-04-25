import fs from "node:fs";
import path from "node:path";
import { env, getRepoRoot } from "./env";

export function getDataDir() {
  return env("VOKK_DATA_DIR", path.join(getRepoRoot(), "data"));
}

export function ensureDataDirs() {
  const dataDir = getDataDir();
  for (const dir of ["uploads", "exports", "cache", "music", "sfx", "brand"]) {
    fs.mkdirSync(path.join(dataDir, dir), { recursive: true });
  }
  return dataDir;
}

export function ensureProjectDirs(projectId: string) {
  const dataDir = ensureDataDirs();
  const uploadDir = path.join(dataDir, "uploads", projectId);
  const exportDir = path.join(dataDir, "exports", projectId);
  const cacheDir = path.join(dataDir, "cache", projectId);
  const framesDir = path.join(uploadDir, "frames");

  for (const dir of [uploadDir, exportDir, cacheDir, framesDir, path.join(uploadDir, "brolls"), path.join(uploadDir, "custom")]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return { dataDir, uploadDir, exportDir, cacheDir, framesDir };
}

export function projectPaths(projectId: string) {
  const dirs = ensureProjectDirs(projectId);
  return {
    ...dirs,
    originalVideo: path.join(dirs.uploadDir, "original.mp4"),
    originalAudio: path.join(dirs.uploadDir, "original_audio.aac"),
    waveform: path.join(dirs.uploadDir, "waveform.png"),
    exportVideo: path.join(dirs.exportDir, "final.mp4")
  };
}

export function resolveInsideData(relativeOrAbsolutePath: string) {
  if (path.isAbsolute(relativeOrAbsolutePath)) {
    if (fs.existsSync(relativeOrAbsolutePath)) return relativeOrAbsolutePath;

    const dataSegment = `${path.sep}data${path.sep}`;
    const dataSegmentIndex = relativeOrAbsolutePath.lastIndexOf(dataSegment);
    if (dataSegmentIndex >= 0) {
      const dataRelativePath = relativeOrAbsolutePath.slice(dataSegmentIndex + dataSegment.length);
      return path.join(getDataDir(), dataRelativePath);
    }

    return relativeOrAbsolutePath;
  }
  return path.join(getRepoRoot(), relativeOrAbsolutePath);
}

export function fileExists(filePath: string | null | undefined) {
  return Boolean(filePath && fs.existsSync(resolveInsideData(filePath)));
}

export function extensionForUpload(name: string) {
  const ext = path.extname(name).toLowerCase();
  if ([".mp4", ".mov", ".webm"].includes(ext)) return ext;
  return ".mp4";
}
