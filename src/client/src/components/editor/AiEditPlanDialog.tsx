import React, { useEffect, useState } from "react";
import { CircleAlert, KeyRound, Loader2, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { vokk } from "@/lib/api";
import { useEditor } from "./EditorContext";
import type { AiEditPlan, OpenAiStatus } from "../../../../shared/api";

type AiEditPlanDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * AI edit planning: collects the OpenAI key once, then asks the model for a
 * short, concrete list of edits for this project. Only caption text and scene
 * timings are sent — the media itself never leaves the machine.
 */
export function AiEditPlanDialog({ open, onOpenChange }: AiEditPlanDialogProps) {
  const { bundle, notify } = useEditor();
  const [status, setStatus] = useState<OpenAiStatus | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [editingKey, setEditingKey] = useState(false);
  const [running, setRunning] = useState(false);
  const [plan, setPlan] = useState<AiEditPlan | null>(bundle.editPlan);

  useEffect(() => {
    if (!open) return;
    setPlan(bundle.editPlan);
    void vokk
      .getOpenAiStatus()
      .then(setStatus)
      .catch(() => setStatus({ configured: false, maskedKey: null, model: "" }));
    // Only refresh when the dialog opens; the plan updates through its own run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const needsKey = !status?.configured || editingKey;

  async function saveKey() {
    const key = keyInput.trim();
    if (!key) return;
    setSavingKey(true);
    try {
      const next = await vokk.setOpenAiKey(key);
      setStatus(next);
      setKeyInput("");
      setEditingKey(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save the API key.");
    } finally {
      setSavingKey(false);
    }
  }

  async function runPlan() {
    setRunning(true);
    try {
      setPlan(await vokk.runAiEditPlan(bundle.project.id));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not build an edit plan.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (running ? undefined : onOpenChange(next))}>
      <DialogContent>
        <DialogTitle className="flex items-center gap-2">
          <Wand2 className="size-4 text-primary" /> AI edit plan
        </DialogTitle>
        <DialogDescription>
          OpenAI reviews this project's captions and scenes, then suggests concrete edits. Only text and timings are
          sent — never the video.
        </DialogDescription>

        {status === null ? (
          <div className="mt-5 flex justify-center py-4">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : needsKey ? (
          <div className="mt-4">
            <label className="text-xs font-semibold text-muted-foreground">OpenAI API key</label>
            <div className="mt-1.5 flex gap-2">
              <Input
                value={keyInput}
                onChange={(event) => setKeyInput(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && void saveKey()}
                type="password"
                placeholder="sk-…"
                autoFocus
                className="bg-secondary/50"
              />
              <Button variant="outline" className="shadow-btn" onClick={() => void saveKey()} disabled={!keyInput.trim() || savingKey}>
                {savingKey ? <Loader2 className="size-4 animate-spin" /> : "Save"}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Stored locally in your VOKK library and verified with OpenAI before it is saved.
            </p>
            {editingKey ? (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2 text-muted-foreground"
                onClick={() => {
                  setEditingKey(false);
                  setKeyInput("");
                }}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2.5">
            <span className="flex items-center gap-2 text-sm font-medium">
              <KeyRound className="size-4 text-muted-foreground" /> {status.maskedKey}
              <span className="rounded-md bg-card px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                {status.model}
              </span>
            </span>
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setEditingKey(true)} disabled={running}>
              Change key
            </Button>
          </div>
        )}

        {plan && !needsKey ? (
          <div className="mt-4 max-h-64 overflow-y-auto rounded-xl border border-border p-3 scrollbar-thin">
            {plan.status === "error" ? (
              <p className="flex items-start gap-2 text-sm text-destructive">
                <CircleAlert className="mt-0.5 size-4 shrink-0" /> {plan.error ?? "The edit plan failed."}
              </p>
            ) : (
              <>
                <p className="text-sm font-medium">{plan.summary}</p>
                <ul className="mt-2.5 space-y-1.5">
                  {plan.actions.map((action, index) => (
                    <li key={index} className="flex gap-2 text-sm text-muted-foreground">
                      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded bg-secondary text-[10px] font-bold text-foreground">
                        {index + 1}
                      </span>
                      {action}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ) : null}

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={running}>
            Close
          </Button>
          <Button onClick={() => void runPlan()} disabled={running || needsKey}>
            {running ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Thinking…
              </>
            ) : (
              <>
                <Sparkles className="size-4" /> {plan ? "Plan again" : "Build plan"}
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
