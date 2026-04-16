export function exportDownloadFileName(title: string | null | undefined) {
  const baseName =
    title
      ?.trim()
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 72) || "vokk-export";

  return `${baseName}-final.mp4`;
}

export function contentDispositionAttachment(filename: string) {
  const asciiFilename = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "");
  return `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
