import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenLine, StickyNote, Trash2, Type, Undo2, X } from "lucide-react";

/* ---------- per-question sticky notes, stored on this device only ---------- */
export interface NoteStroke { c: string; pts: [number, number, number][] } // x, y, width in virtual page units
export interface NoteData { strokes: NoteStroke[]; text: string; updatedAt: string }
export type NotesMap = Record<number, NoteData>;

const NOTES_KEY = "picu_notes_v1";
const WIDTH_KEY = "picu_note_width";
const HEIGHT_KEY = "picu_note_height_vh";
const PEN_KEY = "picu_note_pen_seen";

/* Virtual page the ink lives on, so handwriting survives panel resizes
   and looks the same on phone, iPad and desktop. */
const PAGE_W = 1000;
const PAGE_H = 1400;
const COLORS = [
  { id: "navy", value: "#0b3d91", label: "Navy pen" },
  { id: "gold", value: "#b8860b", label: "Gold pen" },
  { id: "black", value: "#16181d", label: "Black pen" },
  { id: "red", value: "#d92d20", label: "Red pen" },
];

export function loadNotes(): NotesMap {
  try { return JSON.parse(localStorage.getItem(NOTES_KEY) || "{}"); } catch { return {}; }
}
export function persistNotes(notes: NotesMap) {
  try { localStorage.setItem(NOTES_KEY, JSON.stringify(notes)); } catch { /* storage full: keep in-memory */ }
}
export const hasNote = (n?: NoteData) => !!n && (n.strokes.length > 0 || n.text.trim().length > 0);

type Tool = "pen" | "eraser";
type Mode = "draw" | "type";

export function NotePanel({ qid, qLabel, initial, onSave, close }: {
  qid: number;
  qLabel: string;
  initial?: NoteData;
  onSave: (qid: number, note: NoteData) => void;
  close: () => void;
}) {
  const [mode, setMode] = useState<Mode>("draw");
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(() => (document.documentElement.dataset.theme === "dark" ? COLORS[1].value : COLORS[0].value));
  const [strokes, setStrokes] = useState<NoteStroke[]>(initial?.strokes || []);
  const [text, setText] = useState(initial?.text || "");
  const [wide, setWide] = useState(() => matchMedia("(min-width: 768px)").matches);
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem(WIDTH_KEY));
    return saved >= 280 ? saved : 380;
  });
  const [heightVh, setHeightVh] = useState(() => {
    const saved = Number(localStorage.getItem(HEIGHT_KEY));
    return saved >= 32 && saved <= 92 ? saved : 56;
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef<{ id: number; stroke: NoteStroke } | null>(null);
  const latestRef = useRef({ strokes, text });
  latestRef.current = { strokes, text };
  const dirtyRef = useRef(false);

  useEffect(() => {
    const mq = matchMedia("(min-width: 768px)");
    const h = () => setWide(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);

  const flush = useCallback(() => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    onSave(qid, { strokes: latestRef.current.strokes, text: latestRef.current.text, updatedAt: new Date().toISOString() });
  }, [qid, onSave]);

  /* Debounced autosave + flush on close / question change / unmount. */
  useEffect(() => {
    if (!dirtyRef.current) return;
    const t = setTimeout(flush, 350);
    return () => clearTimeout(t);
  }, [strokes, text, flush]);
  useEffect(() => flush, [flush]);
  useEffect(() => {
    const h = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", h);
    return () => document.removeEventListener("visibilitychange", h);
  }, [flush]);

  /* ---------- canvas rendering ---------- */
  const drawStroke = useCallback((ctx: CanvasRenderingContext2D, s: NoteStroke) => {
    if (!s.pts.length) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (s.c === "erase") ctx.globalCompositeOperation = "destination-out";
    else ctx.strokeStyle = s.c;
    if (s.pts.length === 1) {
      const [x, y, w] = s.pts[0];
      ctx.beginPath();
      ctx.arc(x, y, w / 2, 0, Math.PI * 2);
      ctx.fillStyle = s.c === "erase" ? "#000" : s.c;
      ctx.fill();
    } else {
      for (let i = 1; i < s.pts.length; i++) {
        const [x0, y0, w0] = s.pts[i - 1];
        const [x1, y1, w1] = s.pts[i];
        ctx.beginPath();
        ctx.lineWidth = (w0 + w1) / 2;
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }, []);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(canvas.width / PAGE_W, 0, 0, canvas.height / PAGE_H, 0, 0);
    for (const s of latestRef.current.strokes) drawStroke(ctx, s);
  }, [drawStroke]);

  /* Size the canvas to its box at device pixel ratio; redraw on resize. */
  useEffect(() => {
    if (mode !== "draw") return;
    const canvas = canvasRef.current, wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const fit = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      redraw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [mode, redraw]);

  /* ---------- ink input (pen pressure, palm rejection) ---------- */
  const toPage = (e: React.PointerEvent): [number, number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * PAGE_W;
    const y = ((e.clientY - rect.top) / rect.height) * PAGE_H;
    const pressure = e.pointerType === "pen" ? Math.max(e.pressure, 0.05) : 0.5;
    const w = tool === "eraser" ? 34 : e.pointerType === "pen" ? 1.8 + pressure * 3.8 : 3.6;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(w * 100) / 100];
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "pen") localStorage.setItem(PEN_KEY, "1");
    /* Once a pen has been used, fingers scroll instead of drawing (palm rejection). */
    if (e.pointerType === "touch" && localStorage.getItem(PEN_KEY)) return;
    if (drawingRef.current) return;
    e.preventDefault();
    canvasRef.current?.setPointerCapture(e.pointerId);
    const stroke: NoteStroke = { c: tool === "eraser" ? "erase" : color, pts: [toPage(e)] };
    drawingRef.current = { id: e.pointerId, stroke };
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && canvasRef.current) {
      ctx.setTransform(canvasRef.current.width / PAGE_W, 0, 0, canvasRef.current.height / PAGE_H, 0, 0);
      drawStroke(ctx, stroke);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drawingRef.current;
    if (!d || d.id !== e.pointerId) return;
    e.preventDefault();
    const events = typeof e.nativeEvent.getCoalescedEvents === "function"
      ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent];
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && canvasRef.current) {
      ctx.setTransform(canvasRef.current.width / PAGE_W, 0, 0, canvasRef.current.height / PAGE_H, 0, 0);
    }
    for (const ev of events) {
      const pt = toPage({ ...e, clientX: ev.clientX, clientY: ev.clientY, pressure: ev.pressure, pointerType: ev.pointerType } as React.PointerEvent);
      const prev = d.stroke.pts[d.stroke.pts.length - 1];
      if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 1.2) continue;
      d.stroke.pts.push(pt);
      if (ctx) drawStroke(ctx, { c: d.stroke.c, pts: [prev, pt] });
    }
  };

  const endStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drawingRef.current;
    if (!d || d.id !== e.pointerId) return;
    drawingRef.current = null;
    dirtyRef.current = true;
    setStrokes((prev) => [...prev, d.stroke]);
  };

  const undo = () => { dirtyRef.current = true; setStrokes((p) => p.slice(0, -1)); };
  const clearInk = () => { dirtyRef.current = true; setStrokes([]); };
  useEffect(() => { if (mode === "draw" && !drawingRef.current) redraw(); }, [strokes, mode, redraw]);

  /* ---------- drag to resize ---------- */
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => {
      if (wide) setWidth(Math.min(Math.max(window.innerWidth - ev.clientX, 280), Math.min(760, window.innerWidth * 0.65)));
      else setHeightVh(Math.min(Math.max(((window.innerHeight - ev.clientY) / window.innerHeight) * 100, 32), 92));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setWidth((w) => { localStorage.setItem(WIDTH_KEY, String(Math.round(w))); return w; });
      setHeightVh((h) => { localStorage.setItem(HEIGHT_KEY, String(Math.round(h))); return h; });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const style = wide
    ? { width: Math.min(width, window.innerWidth * 0.92) }
    : { height: `${heightVh}dvh` };

  return (
    <aside className={`note-panel ${wide ? "side" : "sheet"}`} style={style} aria-label="My note for this question">
      <div
        className="note-resize"
        onPointerDown={startResize}
        role="separator"
        aria-label={wide ? "Drag to resize note" : "Drag up or down to resize note"}
        aria-orientation={wide ? "vertical" : "horizontal"}
      ><i /></div>

      <header className="note-head">
        <span className="note-title"><StickyNote size={18} /> My Note <small>{qLabel}</small></span>
        <div className="note-modes" role="tablist" aria-label="Note mode">
          <button className={mode === "draw" ? "active" : ""} onClick={() => setMode("draw")} aria-label="Draw with pen">
            <PenLine size={16} /> Draw
          </button>
          <button className={mode === "type" ? "active" : ""} onClick={() => setMode("type")} aria-label="Type note">
            <Type size={16} /> Type
          </button>
        </div>
        <button className="icon-btn note-close" onClick={() => { flush(); close(); }} aria-label="Close note">
          <X size={18} />
        </button>
      </header>

      {mode === "draw" ? (
        <>
          <div className="note-tools">
            {COLORS.map((c) => (
              <button
                key={c.id}
                className={`note-swatch ${tool === "pen" && color === c.value ? "active" : ""}`}
                style={{ background: c.value }}
                aria-label={c.label}
                onClick={() => { setColor(c.value); setTool("pen"); }}
              />
            ))}
            <span className="note-tools-sep" />
            <button className={`note-tool ${tool === "eraser" ? "active" : ""}`} onClick={() => setTool(tool === "eraser" ? "pen" : "eraser")} aria-label="Eraser">
              <Eraser size={18} />
            </button>
            <button className="note-tool" onClick={undo} disabled={!strokes.length} aria-label="Undo last stroke">
              <Undo2 size={18} />
            </button>
            <button className="note-tool" onClick={clearInk} disabled={!strokes.length} aria-label="Clear drawing">
              <Trash2 size={18} />
            </button>
          </div>
          <div className="note-canvas-wrap" ref={wrapRef}>
            <canvas
              ref={canvasRef}
              className="note-canvas"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
            />
            {!strokes.length && (
              <p className="note-empty">Write here with your pen, finger or mouse.<br />Saved on this device, for this question.</p>
            )}
          </div>
        </>
      ) : (
        <textarea
          className="note-text"
          value={text}
          autoFocus
          placeholder="Type your note for this question…"
          onChange={(e) => { dirtyRef.current = true; setText(e.target.value); }}
        />
      )}
      {mode === "type" && strokes.length > 0 && (
        <p className="note-foot">You also have a drawing on this note — switch to Draw to see it.</p>
      )}
      {mode === "draw" && text.trim() && (
        <p className="note-foot">You also have typed text on this note — switch to Type to see it.</p>
      )}
    </aside>
  );
}
