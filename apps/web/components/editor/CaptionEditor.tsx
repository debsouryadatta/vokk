"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import type { CaptionChunk } from "@vokk/shared";
import { formatTime } from "@/lib/format";

type Props = {
  captions: CaptionChunk[];
  savingCaptionId: string | null;
  onSaveCaption: (caption: CaptionChunk, patch: { text?: string; is_visible?: boolean }) => void;
};

export function CaptionEditor({ captions, savingCaptionId, onSaveCaption }: Props) {
  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Caption chunks</h2>
        <span>{captions.length}</span>
      </div>
      <div className="caption-list">
        {captions.map((caption) => (
          <CaptionRow
            key={caption.id}
            caption={caption}
            saving={savingCaptionId === caption.id}
            onSaveCaption={onSaveCaption}
          />
        ))}
      </div>
    </section>
  );
}

function CaptionRow({
  caption,
  saving,
  onSaveCaption
}: {
  caption: CaptionChunk;
  saving: boolean;
  onSaveCaption: Props["onSaveCaption"];
}) {
  const [text, setText] = useState(caption.text);

  useEffect(() => {
    setText(caption.text);
  }, [caption.text]);

  return (
    <div className={`caption-row ${caption.is_visible ? "" : "is-muted"}`}>
      <button
        className="icon-button"
        type="button"
        aria-label={caption.is_visible ? "Hide caption" : "Show caption"}
        onClick={() => onSaveCaption(caption, { is_visible: !caption.is_visible })}
      >
        {caption.is_visible ? <Eye size={16} /> : <EyeOff size={16} />}
      </button>
      <div className="caption-body">
        <div className="caption-meta">
          <span>
            {formatTime(caption.start_time)} - {formatTime(caption.end_time)}
          </span>
          {caption.is_filler ? <strong>filler</strong> : null}
          {saving ? <Loader2 className="spin" size={14} /> : null}
        </div>
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            if (text !== caption.text) onSaveCaption(caption, { text });
          }}
        />
      </div>
    </div>
  );
}
