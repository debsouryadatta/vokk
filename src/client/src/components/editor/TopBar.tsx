import React, { useEffect, useState } from "react";
import { Check, ChevronLeft, Loader2, Redo2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EXPORT_PRESETS } from "../../../../core/constants";
import { useEditor } from "./EditorContext";
import { vokk } from "@/lib/api";

type TopBarProps = {
  onHome: () => void;
  onExport: () => void;
  exporting: boolean;
};

/** Only labels the shortcut hints — both modifiers work on every platform. */
const IS_APPLE = /Mac|iPhone|iPad/.test(navigator.userAgent);

export function TopBar({ onHome, onExport, exporting }: TopBarProps) {
  const { bundle, saving, mutate, undo, redo, canUndo, canRedo } = useEditor();
  const [title, setTitle] = useState(bundle.project.title);
  const preset = EXPORT_PRESETS.find((item) => item.id === bundle.project.export_preset);

  useEffect(() => {
    setTitle(bundle.project.title);
  }, [bundle.project.id, bundle.project.title]);

  function commitTitle() {
    const next = title.trim();
    if (!next || next === bundle.project.title) {
      setTitle(bundle.project.title);
      return;
    }
    void mutate(() => vokk.updateProject(bundle.project.id, { title: next }));
  }

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-card px-3">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Back to projects"
        className="text-muted-foreground hover:text-foreground"
        onClick={onHome}
      >
        <ChevronLeft className="size-4.5" />
      </Button>
      <div className="flex min-w-0 items-center gap-2">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={commitTitle}
          onKeyDown={(event) => {
            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
            if (event.key === "Escape") setTitle(bundle.project.title);
          }}
          aria-label="Project title"
          className="h-7 w-52 truncate rounded-md bg-transparent px-2 text-[14px] font-semibold outline-none transition-colors hover:bg-accent focus:bg-accent"
        />
        {preset ? (
          <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
            {preset.aspectRatio}
          </span>
        ) : null}
      </div>
      <div className="flex-1" />
      <div className="flex items-center gap-0.5">
        <Tooltip delayDuration={350}>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Undo"
              disabled={!canUndo}
              className="text-muted-foreground hover:text-foreground disabled:opacity-35"
              onClick={undo}
            >
              <Undo2 className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Undo ({IS_APPLE ? "⌘Z" : "Ctrl+Z"})</TooltipContent>
        </Tooltip>
        <Tooltip delayDuration={350}>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Redo"
              disabled={!canRedo}
              className="text-muted-foreground hover:text-foreground disabled:opacity-35"
              onClick={redo}
            >
              <Redo2 className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Redo ({IS_APPLE ? "⌘⇧Z" : "Ctrl+Y"})</TooltipContent>
        </Tooltip>
      </div>
      <div className="mx-1 h-5 w-px bg-border" />
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {saving ? (
          <>
            <Loader2 className="size-3.5 animate-spin" /> Saving
          </>
        ) : (
          <>
            <Check className="size-3.5 text-success" /> Saved
          </>
        )}
      </span>
      <Button onClick={onExport} disabled={exporting} className="h-8 px-4 font-semibold">
        {exporting ? (
          <>
            <Loader2 className="size-4 animate-spin" /> Exporting
          </>
        ) : (
          "Export"
        )}
      </Button>
    </header>
  );
}
