import { Fragment, type CSSProperties } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { DEFAULT_FPS } from "@vokk/shared/constants";
import type { CaptionChunk, CaptionStyle } from "@vokk/shared";

type Props = {
  captions: CaptionChunk[];
  styleConfig: CaptionStyle;
  time?: number;
  positionXPct: number;
  positionPct: number;
  fontSize: number;
};

export function CaptionOverlay({ captions, styleConfig, time: sourceTime, positionXPct, positionPct, fontSize }: Props) {
  const frame = useCurrentFrame();
  const time = sourceTime ?? frame / DEFAULT_FPS;
  const active = captions.find((caption) => caption.is_visible && time >= caption.start_time && time <= caption.end_time);

  if (!active) return null;

  const wrapperStyle: CSSProperties = {
    position: "absolute",
    left: `${positionXPct}%`,
    top: `${positionPct}%`,
    transform: "translate(-50%, -50%)",
    width: "84%",
    textAlign: "center",
    fontFamily: `${styleConfig.font_family}, Inter, Arial, sans-serif`,
    fontSize,
    fontWeight: styleConfig.font_weight,
    letterSpacing: styleConfig.letter_spacing,
    lineHeight: 1.05,
    color: styleConfig.color_main,
    WebkitTextStroke: styleConfig.stroke_width
      ? `${styleConfig.stroke_width}px ${styleConfig.color_shadow}`
      : undefined,
    textShadow:
      styleConfig.background_type === "shadow" || styleConfig.background_type === "none"
        ? `0 4px 18px ${styleConfig.color_shadow}`
        : undefined
  };

  const innerStyle = captionShellStyle(styleConfig);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={wrapperStyle}>
        <span style={innerStyle}>
          {active.words.map((word, index) => {
            const isActiveWord = time >= word.start && time <= word.end;
            const decorated = shouldDecorateWord(styleConfig, Boolean(word.highlight), index, active.words.length);
            return (
              <Fragment key={`${word.word}-${index}`}>
                <span style={captionWordStyle(styleConfig, decorated, isActiveWord)}>
                  {word.word}
                  {word.emoji ? ` ${word.emoji}` : styleConfig.emoji_mode && isActiveWord ? " ✦" : ""}
                </span>
                {word.line_break_after ? <span style={captionBreakStyle} /> : null}
              </Fragment>
            );
          })}
        </span>
      </div>
    </AbsoluteFill>
  );
}

function textTransform(value: CaptionStyle["text_case"]): CSSProperties["textTransform"] {
  if (value === "uppercase") return "uppercase";
  if (value === "lowercase") return "lowercase";
  return "capitalize";
}

function captionShellStyle(styleConfig: CaptionStyle): CSSProperties {
  const flexLayout = captionFlexLayout(styleConfig);

  if (styleConfig.background_type === "pill") {
    return {
      ...flexLayout,
      padding: "0.18em 0.42em 0.24em",
      borderRadius: "8px",
      background: styleConfig.layout_style === "badge" ? styleConfig.color_shadow : "rgba(250, 247, 239, 0.9)",
      color: styleConfig.color_main
    };
  }

  if (styleConfig.background_type === "outline") {
    return {
      ...flexLayout,
      padding: "0.08em 0.14em",
      textShadow: `0 3px 0 ${styleConfig.color_shadow}, 0 10px 20px rgba(0,0,0,0.35)`
    };
  }

  return flexLayout;
}

function captionFlexLayout(styleConfig: CaptionStyle): CSSProperties {
  return {
    display: "inline-flex",
    flexWrap: styleConfig.layout_style === "stacked" ? "nowrap" : "wrap",
    flexDirection: styleConfig.layout_style === "stacked" ? "column" : "row",
    alignItems: "center",
    justifyContent: "center",
    columnGap: "0.22em",
    rowGap: "0.1em",
    maxWidth: "100%"
  };
}

function captionWordStyle(
  styleConfig: CaptionStyle,
  decorated: boolean,
  isActiveWord: boolean
): CSSProperties {
  const isBoxed =
    styleConfig.layout_style === "word_boxes" ||
    ((styleConfig.accent_mode === "box" || styleConfig.accent_mode === "badge") && decorated);
  const base: CSSProperties = {
    color: isActiveWord ? styleConfig.color_highlight : styleConfig.color_main,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 0,
    marginBottom: styleConfig.layout_style === "stacked" ? "0.05em" : undefined,
    transform: isActiveWord ? "scale(1.06)" : "scale(1)",
    transition: "transform 80ms linear",
    textTransform: textTransform(styleConfig.text_case),
    fontFamily:
      decorated && styleConfig.accent_font_family
        ? `${styleConfig.accent_font_family}, ${styleConfig.font_family}, serif`
        : undefined,
    fontStyle: decorated && styleConfig.accent_mode === "cursive" ? "italic" : undefined
  };

  if (isBoxed) {
    return {
      ...base,
      color: isActiveWord ? styleConfig.color_highlight : styleConfig.color_main,
      background: isActiveWord ? styleConfig.color_shadow : inactiveBoxBackground(styleConfig),
      borderRadius: "6px",
      padding: "0.02em 0.22em 0.08em",
      textShadow: "none"
    };
  }

  if (styleConfig.accent_mode === "underline" && isActiveWord) {
    return {
      ...base,
      textDecoration: `underline ${styleConfig.color_highlight}`,
      textDecorationThickness: "0.08em",
      textUnderlineOffset: "0.12em"
    };
  }

  if (styleConfig.layout_style === "spotlight" && isActiveWord) {
    return {
      ...base,
      textShadow: `0 0 18px ${styleConfig.color_highlight}, 0 8px 24px ${styleConfig.color_shadow}`
    };
  }

  return base;
}

const captionBreakStyle: CSSProperties = {
  flexBasis: "100%",
  height: 0
};

function shouldDecorateWord(
  styleConfig: CaptionStyle,
  wordHighlight: boolean,
  index: number,
  wordCount: number
) {
  if (styleConfig.layout_style === "word_boxes") return true;
  if (styleConfig.layout_style === "mixed_script") return wordHighlight || index === Math.min(1, wordCount - 1);
  if (styleConfig.accent_mode === "badge" || styleConfig.accent_mode === "box") {
    return wordHighlight || index === Math.min(1, wordCount - 1);
  }
  return wordHighlight;
}

function inactiveBoxBackground(styleConfig: CaptionStyle) {
  return textLooksDark(styleConfig.color_main) ? "rgba(255, 255, 255, 0.86)" : "rgba(0, 0, 0, 0.36)";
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
