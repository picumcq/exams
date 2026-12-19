import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Contrast, Moon, Sun, X } from "lucide-react";

export type ThemeMode = "light" | "system" | "dark";
export const TEXT_STEPS = [85, 92, 100, 110, 120];
const EVENT = "picu-appearance-change";

const modeKey = (p: string) => `${p}_theme_mode`;
const textKey = (p: string) => `${p}_text_step`;

export function loadThemeMode(prefix: string): ThemeMode {
  const v = localStorage.getItem(modeKey(prefix));
  return v === "light" || v === "dark" || v === "system" ? v : "system";
}
export function loadTextStep(prefix: string): number {
  const raw = localStorage.getItem(textKey(prefix));
  const v = raw === null ? NaN : Number(raw);
  return Number.isInteger(v) && v >= 0 && v < TEXT_STEPS.length ? v : 2;
}
function apply(prefix: string, mode: ThemeMode, step: number) {
  const dark = mode === "dark" ||
    (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.themeMode = mode;
  document.documentElement.style.setProperty("--q-font-scale", String(TEXT_STEPS[step] / 100));
  document.documentElement.style.setProperty("--app-font-scale", String(TEXT_STEPS[step] / 100));
  localStorage.setItem(modeKey(prefix), mode);
  localStorage.setItem(textKey(prefix), String(step));
  localStorage.setItem(`${prefix}_theme`, dark ? "dark" : "light");
}

/** Call once in App root: applies saved appearance + follows OS in System mode. */
export function useAppearance(prefix: string) {
  const [mode, setMode] = useState<ThemeMode>(() => loadThemeMode(prefix));
  const [step, setStep] = useState<number>(() => loadTextStep(prefix));
  useEffect(() => { apply(prefix, mode, step); }, [prefix, mode, step]);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onOs = () => { if (loadThemeMode(prefix) === "system") apply(prefix, "system", loadTextStep(prefix)); };
    const onChange = () => { setMode(loadThemeMode(prefix)); setStep(loadTextStep(prefix)); };
    mq.addEventListener?.("change", onOs);
    window.addEventListener(EVENT, onChange);
    return () => { mq.removeEventListener?.("change", onOs); window.removeEventListener(EVENT, onChange); };
  }, [prefix]);
  return { mode, step };
}

function update(prefix: string, mode: ThemeMode, step: number) {
  apply(prefix, mode, step);
  window.dispatchEvent(new Event(EVENT));
}

export function AppearanceButton({ prefix, className = "" }: { prefix: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={`aa-btn ${className}`} onClick={() => setOpen(true)}
        aria-label="Appearance: theme and text size" title="Appearance">
        <span className="aa-big">A</span><span className="aa-small">a</span>
      </button>
      {open && <AppearanceSheet prefix={prefix} close={() => setOpen(false)} />}
    </>
  );
}

function AppearanceSheet({ prefix, close }: { prefix: string; close: () => void }) {
  const [mode, setMode] = useState<ThemeMode>(() => loadThemeMode(prefix));
  const [step, setStep] = useState<number>(() => loadTextStep(prefix));
  const [closing, setClosing] = useState(false);
  const [dragY, setDragY] = useState(0);
  const drag = useRef<{ y: number; id: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const dismiss = () => {
    if (closing) return;
    setClosing(true);
    timer.current = window.setTimeout(close, 240);
  };
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") dismiss(); };
    const onNav = () => close();
    window.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", onNav);
    window.addEventListener("popstate", onNav);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("hashchange", onNav);
      window.removeEventListener("popstate", onNav);
      window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pickMode = (m: ThemeMode) => { setMode(m); update(prefix, m, step); };
  const pickStep = (s: number) => {
    const next = Math.min(TEXT_STEPS.length - 1, Math.max(0, s));
    setStep(next); update(prefix, mode, next);
  };
  const themes = [
    { id: "light" as ThemeMode, label: "Light", Icon: Sun },
    { id: "system" as ThemeMode, label: "System", Icon: Contrast },
    { id: "dark" as ThemeMode, label: "Dark", Icon: Moon },
  ];
  // Portal to <body>: the Aa button sits inside glass/animated headers, whose
  // backdrop-filter/transform would otherwise trap position:fixed inside the
  // header box (sheet stuck at top, page scrolling behind it).
  return createPortal(
    <div className={`sheet-backdrop appearance-backdrop ${closing ? "closing" : ""}`}
      onPointerDown={(e) => { if (e.target === e.currentTarget) dismiss(); }}>
      <div className="sheet appearance-sheet" role="dialog" aria-modal="true" aria-label="Appearance"
        style={dragY ? { transform: `translateY(${dragY}px)`, animation: "none" } : undefined}>
        <div className="sheet-drag-zone"
          onPointerDown={(e) => { drag.current = { y: e.clientY, id: e.pointerId }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e) => { if (drag.current?.id === e.pointerId) setDragY(Math.max(0, e.clientY - drag.current.y)); }}
          onPointerUp={(e) => { if (drag.current?.id !== e.pointerId) return; drag.current = null; if (dragY > 70) dismiss(); else setDragY(0); }}
          onPointerCancel={() => { drag.current = null; setDragY(0); }}>
          <div className="grabber" />
          <div className="appearance-head">
            <h2>Appearance</h2>
            <button className="appearance-close" onClick={dismiss} aria-label="Close appearance">
              <X size={18} strokeWidth={2.2} />
            </button>
          </div>
        </div>
        <p className="appearance-label">Theme</p>
        <div className="theme-segmented" role="radiogroup" aria-label="Theme">
          {themes.map(({ id, label, Icon }) => (
            <button key={id} role="radio" aria-checked={mode === id}
              className={mode === id ? "active" : ""} onClick={() => pickMode(id)}>
              <Icon size={19} strokeWidth={1.9} /><span>{label}</span>
              {mode === id && <i className="theme-dot" aria-hidden />}
            </button>
          ))}
        </div>
        <div className="appearance-label-row">
          <p className="appearance-label">Text size</p>
          <span className="appearance-pct">{TEXT_STEPS[step]}%</span>
        </div>
        <div className="text-size-bar">
          <button className="text-step-btn" onClick={() => pickStep(step - 1)}
            disabled={step === 0} aria-label="Decrease text size">A−</button>
          <div className="text-track" role="radiogroup" aria-label="Text size">
            <span className="text-track-line" aria-hidden />
            {TEXT_STEPS.map((pct, i) => (
              <button key={pct} role="radio" aria-checked={step === i}
                aria-label={`${pct}%`} className={step === i ? "active" : ""}
                onClick={() => pickStep(i)}><i aria-hidden /></button>
            ))}
          </div>
          <button className="text-step-btn large" onClick={() => pickStep(step + 1)}
            disabled={step === TEXT_STEPS.length - 1} aria-label="Increase text size">A+</button>
        </div>
        <p className="appearance-foot">Applies instantly · saved on this device</p>
      </div>
    </div>,
    document.body,
  );
}
