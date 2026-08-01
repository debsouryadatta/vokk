import React, { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Home } from "./screens/Home";
import { Editor } from "./screens/Editor";
import { TooltipProvider } from "@/components/ui/tooltip";
import { VIDEO_ACCEPT, pickFile, vokk } from "@/lib/api";
import type { AppProjectBundle, AppState } from "../../shared/api";

type Toast = { id: number; message: string };

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [bundle, setBundle] = useState<AppProjectBundle | null>(null);
  const [view, setView] = useState<"home" | "editor">("home");
  const [creating, setCreating] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4000);
  }, []);

  const refresh = useCallback(async () => {
    const next = await vokk.getState();
    setState(next);
    return next;
  }, []);

  useEffect(() => {
    refresh().catch((error) => notify(error instanceof Error ? error.message : "Could not start VOKK."));
  }, [refresh, notify]);

  const openProject = useCallback(
    async (projectId: string) => {
      try {
        const next = await vokk.getProjectBundle(projectId);
        if (!next) {
          notify("Could not open this project.");
          return;
        }
        setBundle(next);
        setView("editor");
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not open this project.");
      }
    },
    [notify]
  );

  const createProject = useCallback(
    async (sourcePath: string, title?: string) => {
      setCreating(true);
      try {
        const project = await vokk.createProject({
          sourcePath,
          title,
          autoEditPreset: "bold_shorts",
          exportPreset: "shorts_1080p"
        });
        await refresh();
        await openProject(project.id);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not create the project.");
      } finally {
        setCreating(false);
      }
    },
    [refresh, openProject, notify]
  );

  /**
   * Browser import: pick a file, stream it to the local server, then build the
   * project from the copy the server parked in the VOKK home.
   */
  const importVideo = useCallback(
    async (file?: File) => {
      const chosen = file ?? (await pickFile(VIDEO_ACCEPT));
      if (!chosen) return;
      setCreating(true);
      setUploadPct(0);
      try {
        const upload = await vokk.uploadVideo(chosen, (fraction) => setUploadPct(Math.round(fraction * 100)));
        setUploadPct(null);
        await createProject(upload.path, stripExtension(upload.name));
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not import the video.");
      } finally {
        setUploadPct(null);
        setCreating(false);
      }
    },
    [createProject, notify]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      try {
        await vokk.deleteProject(projectId);
        await refresh();
        notify("Project deleted");
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not delete the project.");
      }
    },
    [refresh, notify]
  );

  const goHome = useCallback(() => {
    setView("home");
    setBundle(null);
    void refresh();
  }, [refresh]);

  return (
    <TooltipProvider delayDuration={300}>
    <div className="h-full w-full">
      {!state ? (
        <div className="flex h-full items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : view === "editor" && bundle ? (
        <Editor bundle={bundle} setBundle={setBundle} onHome={goHome} notify={notify} />
      ) : (
        <Home
          state={state}
          creating={creating}
          uploadPct={uploadPct}
          onImport={() => void importVideo()}
          onImportFile={(file) => void importVideo(file)}
          onCreateFromSample={(path, name) => void createProject(path, name)}
          onOpen={(projectId) => void openProject(projectId)}
          onDelete={(projectId) => void deleteProject(projectId)}
        />
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex flex-col items-center gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto animate-in fade-in slide-in-from-bottom-2 rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-card shadow-pop"
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
    </TooltipProvider>
  );
}

function stripExtension(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "") || fileName;
}
