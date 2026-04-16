"use client";

import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { CaptionStyle } from "@vokk/shared";

type Props = {
  styles: CaptionStyle[];
  selectedId?: string;
  onSelect: (id: string) => Promise<void> | void;
};

const styleTabs = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "trend", label: "Trend" },
  { id: "emoji", label: "Emoji" },
  { id: "premium", label: "Premium" },
  { id: "speakers", label: "Speakers" }
] as const;

type StyleTabId = (typeof styleTabs)[number]["id"];

export function CaptionStylePicker({ styles, selectedId, onSelect }: Props) {
  const [activeTab, setActiveTab] = useState<StyleTabId>("all");
  const visibleStyles = useMemo(() => {
    if (activeTab === "all") return styles;
    return styles.filter((style) => style.style_tags.includes(activeTab));
  }, [activeTab, styles]);

  return (
    <section className="tool-section">
      <div className="section-heading">
        <h2>Caption styles</h2>
        <span>{visibleStyles.length}</span>
      </div>
      <div className="style-tabs" role="tablist" aria-label="Caption style categories">
        {styleTabs.map((tab) => (
          <button
            key={tab.id}
            className={activeTab === tab.id ? "is-selected" : ""}
            type="button"
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="style-grid">
        {visibleStyles.map((style) => (
          <button
            key={style.id}
            className={selectedId === style.id ? "is-selected" : ""}
            type="button"
            onClick={() => onSelect(style.id)}
            style={{
              color: style.color_main,
              fontFamily: `${style.font_family}, Inter, sans-serif`
            }}
          >
            <StylePreview style={style} />
            <strong>{style.name}</strong>
            <small>
              {style.template_category} · {style.layout_style.replace("_", " ")}
            </small>
          </button>
        ))}
      </div>
    </section>
  );
}

function StylePreview({ style }: { style: CaptionStyle }) {
  const words = previewWordsForStyle(style);
  const activeIndex = Math.min(1, words.length - 1);

  return (
    <span className={`style-preview preview-${style.layout_style}`} style={previewShellStyle(style)}>
      {words.map((word, index) => {
        const isActive = index === activeIndex;
        const decorated = shouldDecoratePreviewWord(style, index, activeIndex);
        return (
          <i key={word} style={previewWordStyle(style, decorated, isActive)}>
            {word}
            {style.accent_mode === "emoji" && isActive ? " ✦" : ""}
          </i>
        );
      })}
    </span>
  );
}

function previewWordsForStyle(style: CaptionStyle) {
  if (style.layout_style === "mixed_script") return ["that", "agent"];
  if (style.layout_style === "word_boxes") return ["Agent", "Perf"];
  if (style.layout_style === "stacked") return ["Agent", "acts"];
  if (style.layout_style === "badge") return ["Agent", "Now"];
  return ["Agent", "Performs"];
}

function previewShellStyle(style: CaptionStyle): CSSProperties {
  if (style.background_type === "pill") {
    return {
      background: style.color_shadow,
      color: style.color_main,
      boxShadow: `0 8px 18px ${shadowColor(style)}`
    };
  }

  return {
    color: style.color_main,
    textShadow: `0 5px 18px ${style.color_shadow}`
  };
}

function previewWordStyle(style: CaptionStyle, decorated: boolean, isActive: boolean): CSSProperties {
  const base: CSSProperties = {
    fontFamily: decorated && style.accent_font_family ? `${style.accent_font_family}, serif` : undefined,
    color: isActive ? style.color_highlight : style.color_main,
    fontStyle: style.accent_mode === "cursive" && decorated ? "italic" : undefined,
    textTransform: style.text_case === "title" ? "capitalize" : style.text_case
  };

  const isBoxed =
    style.layout_style === "word_boxes" ||
    ((style.accent_mode === "box" || style.accent_mode === "badge") && decorated);

  if (isBoxed) {
    return {
      ...base,
      color: isActive ? style.color_highlight : style.color_main,
      background: isActive ? style.color_shadow : inactivePreviewBoxBackground(style),
      borderRadius: "4px",
      padding: "0.05em 0.22em",
      textShadow: "none"
    };
  }

  if (style.accent_mode === "underline" && isActive) {
    return {
      ...base,
      textDecoration: `underline ${style.color_highlight}`,
      textUnderlineOffset: "0.12em"
    };
  }

  return base;
}

function shouldDecoratePreviewWord(style: CaptionStyle, index: number, activeIndex: number) {
  if (style.layout_style === "mixed_script") return index === activeIndex;
  if (style.layout_style === "word_boxes") return true;
  if (style.accent_mode === "box" || style.accent_mode === "badge") return index === activeIndex;
  return index === activeIndex;
}

function shadowColor(style: CaptionStyle) {
  if (style.color_shadow.startsWith("#")) return `${style.color_shadow}66`;
  return style.color_shadow;
}

function inactivePreviewBoxBackground(style: CaptionStyle) {
  return textLooksDark(style.color_main) ? "rgba(255, 255, 255, 0.88)" : "rgba(0, 0, 0, 0.34)";
}

function textLooksDark(color: string) {
  if (!color.startsWith("#") || ![4, 7].includes(color.length)) return false;
  const hex =
    color.length === 4
      ? color
          .slice(1)
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : color.slice(1);
  const red = Number.parseInt(hex.slice(0, 2), 16);
  const green = Number.parseInt(hex.slice(2, 4), 16);
  const blue = Number.parseInt(hex.slice(4, 6), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000 < 120;
}
