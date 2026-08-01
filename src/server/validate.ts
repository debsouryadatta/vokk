import { AUTO_EDIT_PRESETS, EXPORT_PRESETS } from "../core/constants";
import { VokkUserError } from "../shared/errors";
import { isAllowedPexelsUrl } from "./pexels";
import type {
  CreateCaptionInput,
  CreateCutInput,
  CreateProjectInput,
  ImportTranscriptInput,
  UpdateCaptionInput,
  UpdateCutInput,
  UpdateProjectInput
} from "../shared/api";

/**
 * Every value that crosses the HTTP boundary is validated here before it can
 * reach SQLite, the filesystem, or a child process. The API server is bound to
 * loopback, but the browser is still an untrusted caller.
 */

export class HttpError extends VokkUserError {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function badRequest(message: string) {
  return new HttpError(message, 400);
}

export function validateId(value: unknown, label: string) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw badRequest(`${label} id is invalid.`);
  }
  return value;
}

export function validateCreateProjectInput(value: unknown): CreateProjectInput {
  const input = assertPlainObject(value, "Project input");
  const autoEditPreset = validateEnum(input.autoEditPreset, AUTO_EDIT_PRESETS.map((preset) => preset.id), "Auto edit preset");
  const exportPreset = validateEnum(input.exportPreset, EXPORT_PRESETS.map((preset) => preset.id), "Export preset");
  return {
    title: input.title === undefined ? undefined : validateOptionalString(input.title, "Project title", 120),
    sourcePath: input.sourcePath === undefined ? undefined : validateOptionalString(input.sourcePath, "Source path", 4096),
    autoEditPreset,
    exportPreset
  };
}

export function validateUpdateProjectInput(value: unknown): UpdateProjectInput {
  const input = assertPlainObject(value, "Project update");
  return {
    title: input.title === undefined ? undefined : validateOptionalString(input.title, "Project title", 120),
    bgMusicPath: input.bgMusicPath === undefined ? undefined : validateOptionalNullableString(input.bgMusicPath, "Music path", 4096),
    bgMusicVolume: input.bgMusicVolume === undefined ? undefined : validateFiniteNumber(input.bgMusicVolume, "Music volume"),
    captionFontSize: input.captionFontSize === undefined ? undefined : validateFiniteNumber(input.captionFontSize, "Caption size"),
    captionPositionPct: input.captionPositionPct === undefined ? undefined : validateFiniteNumber(input.captionPositionPct, "Caption position"),
    captionStyleId: input.captionStyleId === undefined ? undefined : validateString(input.captionStyleId, "Caption style", 64)
  };
}

export function validateUpdateCaptionInput(value: unknown): UpdateCaptionInput {
  const input = assertPlainObject(value, "Caption update");
  return {
    text: input.text === undefined ? undefined : validateString(input.text, "Caption text", 240),
    startTime: input.startTime === undefined ? undefined : validateFiniteNumber(input.startTime, "Caption start time"),
    endTime: input.endTime === undefined ? undefined : validateFiniteNumber(input.endTime, "Caption end time"),
    isVisible: input.isVisible === undefined ? undefined : validateBoolean(input.isVisible, "Caption visibility")
  };
}

export function validateCreateCaptionInput(value: unknown): CreateCaptionInput {
  const input = assertPlainObject(value, "Caption input");
  return {
    text: validateString(input.text, "Caption text", 240),
    startTime: input.startTime === undefined ? undefined : validateFiniteNumber(input.startTime, "Caption start time"),
    endTime: input.endTime === undefined ? undefined : validateFiniteNumber(input.endTime, "Caption end time"),
    afterCaptionId:
      input.afterCaptionId === undefined || input.afterCaptionId === null
        ? null
        : validateId(input.afterCaptionId, "Caption")
  };
}

export function validateImportTranscriptInput(value: unknown): ImportTranscriptInput {
  const input = assertPlainObject(value, "Transcript import");
  return {
    text: validateString(input.text, "Transcript text", 40000)
  };
}

export function validateCreateCutInput(value: unknown): CreateCutInput {
  const input = assertPlainObject(value, "Cut input");
  return {
    startTime: validateFiniteNumber(input.startTime, "Cut start time"),
    endTime: validateFiniteNumber(input.endTime, "Cut end time"),
    transcriptExcerpt:
      input.transcriptExcerpt === undefined
        ? undefined
        : validateOptionalNullableString(input.transcriptExcerpt, "Cut note", 180) ?? undefined,
    reason: input.reason === undefined ? undefined : (validateEnum(input.reason, ["manual", "silence"], "Cut reason") as "manual" | "silence")
  };
}

export function validateCreateCutInputs(value: unknown): CreateCutInput[] {
  if (!Array.isArray(value) || value.length > 500) throw badRequest("Cut list is invalid.");
  return value.map((input) => validateCreateCutInput(input));
}

export function validateUpdateCutInput(value: unknown): UpdateCutInput {
  const input = assertPlainObject(value, "Cut update");
  return {
    startTime: input.startTime === undefined ? undefined : validateFiniteNumber(input.startTime, "Cut start time"),
    endTime: input.endTime === undefined ? undefined : validateFiniteNumber(input.endTime, "Cut end time"),
    transcriptExcerpt: input.transcriptExcerpt === undefined ? undefined : validateOptionalNullableString(input.transcriptExcerpt, "Cut note", 180),
    isApplied: input.isApplied === undefined ? undefined : validateBoolean(input.isApplied, "Cut applied state")
  };
}

export function validateStockSearchInput(value: unknown): { query: string; type: "video" | "image" } {
  const input = assertPlainObject(value, "Stock search");
  return {
    query: validateString(input.query, "Search query", 100).trim(),
    type: validateEnum(input.type, ["video", "image"], "Stock media type")
  };
}

export function validateBrollRangeInput(value: unknown): { startTime: number; endTime: number } {
  const input = assertPlainObject(value, "B-roll range");
  const startTime = validateFiniteNumber(input.startTime, "B-roll start time");
  const endTime = validateFiniteNumber(input.endTime, "B-roll end time");
  if (startTime < 0 || endTime - startTime < 0.1) throw badRequest("B-roll time range is invalid.");
  return { startTime, endTime };
}

export function validateAddLocalBrollInput(value: unknown) {
  const input = assertPlainObject(value, "B-roll input");
  return {
    ...validateBrollRangeInput(input),
    uploadPath: validateString(input.uploadPath, "Upload path", 4096)
  };
}

export function validateApplyStockBrollInput(value: unknown) {
  const input = assertPlainObject(value, "B-roll input");
  const range = validateBrollRangeInput(input);
  const rawAsset = assertPlainObject(input.asset, "Stock asset");
  const downloadUrl = validateString(rawAsset.download_url, "Download URL", 2048);
  if (!isAllowedPexelsUrl(downloadUrl)) throw badRequest("Stock media must come from Pexels.");
  const id = validateString(rawAsset.id, "Stock asset id", 64).replace(/[^a-zA-Z0-9_-]/g, "");
  return {
    ...range,
    query: optionalCleanString(input.query, 100),
    asset: {
      id: id || "asset",
      type: validateEnum(rawAsset.type, ["video", "image"], "Stock asset type"),
      download_url: downloadUrl,
      title: optionalCleanString(rawAsset.title, 160),
      author: optionalCleanString(rawAsset.author, 120),
      source_url: optionalHttpsUrl(rawAsset.source_url)
    }
  };
}

export function validateApiKey(value: unknown, label: string): string | null {
  if (value !== null && typeof value !== "string") throw badRequest(`${label} key is invalid.`);
  const trimmed = typeof value === "string" ? value.trim() : null;
  if (trimmed && (trimmed.length < 16 || trimmed.length > 128)) {
    throw badRequest(`That does not look like a ${label} API key.`);
  }
  return trimmed || null;
}

export function optionalCleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, maxLength) : null;
}

function optionalHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export function assertPlainObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw badRequest(`${label} is invalid.`);
  }
  return value as Record<string, unknown>;
}

export function validateEnum<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw badRequest(`${label} is invalid.`);
  }
  return value as T;
}

export function validateString(value: unknown, label: string, maxLength: number) {
  if (typeof value !== "string") throw badRequest(`${label} is invalid.`);
  const trimmed = value.trim();
  if (!trimmed) throw badRequest(`${label} cannot be empty.`);
  if (value.length > maxLength) throw badRequest(`${label} is too long.`);
  return value;
}

export function validateOptionalString(value: unknown, label: string, maxLength: number) {
  if (value === undefined) return undefined;
  return validateString(value, label, maxLength);
}

export function validateOptionalNullableString(value: unknown, label: string, maxLength: number) {
  if (value === null) return null;
  return validateString(value, label, maxLength);
}

export function validateFiniteNumber(value: unknown, label: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw badRequest(`${label} must be a finite number.`);
  }
  return value;
}

export function validateBoolean(value: unknown, label: string) {
  if (typeof value !== "boolean") throw badRequest(`${label} must be true or false.`);
  return value;
}
