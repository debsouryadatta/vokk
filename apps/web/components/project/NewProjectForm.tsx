"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Film, UploadCloud } from "lucide-react";
import type { AUTO_EDIT_PRESETS, EXPORT_PRESETS } from "@vokk/shared/constants";
import type { AutoEditPresetId, ExportPresetId, Project } from "@vokk/shared";
import { APP_BRAND, AUTOPILOT_STEPS } from "@/lib/brand";

type Props = {
  presets: typeof AUTO_EDIT_PRESETS;
  exportPresets: typeof EXPORT_PRESETS;
};

export function NewProjectForm({ presets, exportPresets }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [autoEditPreset, setAutoEditPreset] = useState<AutoEditPresetId>("clean_explainer");
  const [exportPreset, setExportPreset] = useState<ExportPresetId>("shorts_1080p");
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<"idle" | "creating" | "uploading" | "queued">("idle");
  const [error, setError] = useState<string | null>(null);

  const selectedName = useMemo(
    () => presets.find((preset) => preset.id === autoEditPreset)?.name ?? "Clean Autopilot",
    [autoEditPreset, presets]
  );

  async function submit() {
    if (!file) {
      setError("Choose a video file first.");
      return;
    }

    setError(null);
    setPhase("creating");
    const createResponse = await fetch("/api/projects/create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: title || file.name.replace(/\.[^.]+$/, ""),
        autoEditPreset,
        exportPreset
      })
    });

    if (!createResponse.ok) {
      setError("Could not create project.");
      setPhase("idle");
      return;
    }

    const { project } = (await createResponse.json()) as { project: Project };
    await upload(project.id, file);
  }

  function upload(projectId: string, uploadFile: File) {
    return new Promise<void>((resolve) => {
      setPhase("uploading");
      const xhr = new XMLHttpRequest();
      const form = new FormData();
      form.append("file", uploadFile);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          setProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          setPhase("queued");
          router.push(`/editor/${projectId}`);
          resolve();
          return;
        }

        setError("Upload failed.");
        setPhase("idle");
        resolve();
      };

      xhr.onerror = () => {
        setError("Upload failed.");
        setPhase("idle");
        resolve();
      };

      xhr.open("POST", `/api/projects/${projectId}/upload`);
      xhr.send(form);
    });
  }

  function selectFile(nextFile: File | undefined) {
    if (!nextFile) return;
    setFile(nextFile);
    if (!title) setTitle(nextFile.name.replace(/\.[^.]+$/, ""));
  }

  return (
    <section className="create-workspace">
      <div className="create-copy">
        <p className="eyebrow">{APP_BRAND.eyebrow}</p>
        <h1>Upload once. Customize the rules. Let the edit build itself.</h1>
        <p>{APP_BRAND.description}</p>
        <div className="brand-promise-list" aria-label="What VOKK builds">
          {AUTOPILOT_STEPS.map((step) => (
            <span key={step}>{step}</span>
          ))}
        </div>
      </div>

      <div className="create-form">
        <label className="field-label">
          Edit name
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Founder demo cut"
          />
        </label>

        <button
          className={`drop-zone ${dragging ? "is-dragging" : ""}`}
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            selectFile(event.dataTransfer.files[0]);
          }}
        >
          <UploadCloud size={26} />
          <span>{file ? file.name : "Choose or drop the raw video"}</span>
          <small>MP4, MOV, or WebM · best for clips under 3 minutes</small>
          <input
            ref={inputRef}
            hidden
            type="file"
            accept="video/mp4,video/quicktime,video/webm"
            onChange={(event) => selectFile(event.target.files?.[0])}
          />
        </button>

        <div className="option-group">
          <div>
            <p className="field-title">Autopilot style</p>
            <p className="field-note">{selectedName}</p>
          </div>
          <div className="preset-grid">
            {presets.map((preset) => (
              <button
                key={preset.id}
                className={`preset-button ${autoEditPreset === preset.id ? "is-selected" : ""}`}
                type="button"
                onClick={() => setAutoEditPreset(preset.id)}
              >
                <span>
                  {autoEditPreset === preset.id ? <Check size={14} /> : <Film size={14} />}
                  {preset.name}
                </span>
                <small>{preset.description}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="segmented-control" aria-label="Export preset">
          {exportPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={exportPreset === preset.id ? "is-selected" : ""}
              onClick={() => setExportPreset(preset.id)}
            >
              <span>{preset.name}</span>
              <small>
                {preset.width}x{preset.height} · {preset.aspectRatio}
              </small>
            </button>
          ))}
        </div>

        {phase !== "idle" ? (
          <div className="upload-progress">
            <span>{phase === "creating" ? "Creating project" : phase === "queued" ? "Queued" : "Uploading"}</span>
            <div>
              <i style={{ width: `${phase === "uploading" ? progress : 100}%` }} />
            </div>
          </div>
        ) : null}

        {error ? <p className="form-error">{error}</p> : null}

        <button className="primary-action wide" type="button" onClick={submit} disabled={phase !== "idle"}>
          Build My Cut
        </button>
      </div>
    </section>
  );
}
