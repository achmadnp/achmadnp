"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { ExternalLink, X } from "lucide-react";

type Rect = { x: number; y: number; w: number; h: number };

const MIN_W = 320;
const MIN_H = 240;
const FADE_MS = 200;

type Props = {
  title: string;
  url: string;
  onClose: () => void;
};

type Edge = "r" | "b" | "br" | "l" | "t" | "tl" | "tr" | "bl";

function clampRect(r: Rect): Rect {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(Math.max(r.w, Math.min(MIN_W, vw)), vw);
  const h = Math.min(Math.max(r.h, Math.min(MIN_H, vh)), vh);
  // keep the title bar reachable
  const x = Math.min(Math.max(r.x, 0), vw - w);
  const y = Math.min(Math.max(r.y, 0), vh - 40);
  return { x, y, w, h };
}

export function FloatingWindow({ title, url, onClose }: Props) {
  const [mounted, setMounted] = React.useState(false);
  const [rect, setRect] = React.useState<Rect>({ x: 40, y: 40, w: 640, h: 440 });
  const [interacting, setInteracting] = React.useState(false);
  const [visible, setVisible] = React.useState(false);
  const closing = React.useRef(false);
  // Only auto-close on leave once the cursor has actually been inside.
  const entered = React.useRef(false);
  const ignoreLeave = React.useRef(false);
  const gesture = React.useRef<{
    mode: "move" | Edge;
    px: number;
    py: number;
    start: Rect;
  } | null>(null);

  React.useEffect(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(720, vw - 24);
    const h = Math.min(480, vh - 24);
    setRect(clampRect({ x: (vw - w) / 2, y: (vh - h) / 2, w, h }));
    setMounted(true);
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const requestClose = React.useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setVisible(false);
    setTimeout(onClose, FADE_MS);
  }, [onClose]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && requestClose();
    const onResize = () => setRect((r) => clampRect(r));
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [requestClose]);

  const begin =
    (mode: "move" | Edge) => (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { mode, px: e.clientX, py: e.clientY, start: rect };
      setInteracting(true);
    };

  const move = (e: React.PointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.px;
    const dy = e.clientY - g.py;
    const s = g.start;
    if (g.mode === "move") {
      setRect(clampRect({ ...s, x: s.x + dx, y: s.y + dy }));
      return;
    }
    let { x, y, w, h } = s;
    if (g.mode.includes("r")) w = Math.max(MIN_W, s.w + dx);
    if (g.mode.includes("b")) h = Math.max(MIN_H, s.h + dy);
    if (g.mode.includes("l")) {
      w = Math.max(MIN_W, s.w - dx);
      x = s.x + (s.w - w);
    }
    if (g.mode.includes("t")) {
      h = Math.max(MIN_H, s.h - dy);
      y = s.y + (s.h - h);
    }
    setRect(clampRect({ x, y, w, h }));
  };

  const end = (e: React.PointerEvent<HTMLElement>) => {
    if (!gesture.current) return;
    gesture.current = null;
    ignoreLeave.current = true;
    setInteracting(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handle = (edge: Edge, className: string) => (
    <div
      onPointerDown={begin(edge)}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className={`absolute z-10 touch-none ${className}`}
    />
  );

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-label={`${title} preview`}
      onPointerEnter={() => {
        entered.current = true;
        ignoreLeave.current = false;
      }}
      onPointerLeave={(e) => {
        if (
          e.pointerType !== "mouse" ||
          !entered.current ||
          ignoreLeave.current ||
          gesture.current
        )
          return;
        requestClose();
      }}
      className="fixed z-[100] flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-2xl transition-[opacity,transform] ease-out"
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        opacity: visible ? 1 : 0,
        transform: visible ? "scale(1)" : "scale(0.96)",
        transitionDuration: `${FADE_MS}ms`,
        pointerEvents: visible ? "auto" : "none",
      }}
    >
      <div
        onPointerDown={begin("move")}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className="flex h-10 shrink-0 cursor-grab touch-none select-none items-center gap-2 border-b border-border bg-muted px-3 active:cursor-grabbing"
      >
        <span className="truncate font-mono text-xs text-muted-foreground">
          {title} — {url.replace(/^https?:\/\//, "")}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Open in new tab"
            className="rounded p-1 text-muted-foreground hover:text-primary"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={requestClose}
            aria-label="Close preview"
            className="rounded p-1 text-muted-foreground hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 bg-background">
        <iframe
          src={url}
          title={`${title} preview`}
          className="h-full w-full border-0 bg-white"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          referrerPolicy="no-referrer"
        />
        {/* iframes swallow pointer events; cover while dragging/resizing */}
        {interacting && <div className="absolute inset-0" />}
      </div>

      {handle("r", "right-0 top-2 bottom-2 w-1.5 cursor-ew-resize")}
      {handle("l", "left-0 top-2 bottom-2 w-1.5 cursor-ew-resize")}
      {handle("b", "bottom-0 left-2 right-2 h-1.5 cursor-ns-resize")}
      {handle("t", "top-0 left-2 right-2 h-1.5 cursor-ns-resize")}
      {handle("br", "bottom-0 right-0 h-4 w-4 cursor-nwse-resize")}
      {handle("bl", "bottom-0 left-0 h-4 w-4 cursor-nesw-resize")}
      {handle("tl", "top-0 left-0 h-4 w-4 cursor-nwse-resize")}
      {handle("tr", "top-0 right-0 h-4 w-4 cursor-nesw-resize")}
    </div>,
    document.body,
  );
}
