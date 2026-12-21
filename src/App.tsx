import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity, BookOpen, Bookmark, Brain, Check, ChevronLeft, ChevronRight, Clock3,
  Flame, GraduationCap, HeartPulse, Home, Layers, Library, List, ListChecks, Maximize2, Minus, Moon, Play,
  Crown, Download, MoreVertical, Plus, RotateCcw, Search, Share, Shuffle, Smartphone, Sparkles, Stethoscope, StickyNote, Sun, Target, Trash2, Trophy, X, Zap,
} from "lucide-react";
import { getAllQuestions, loadAllQuestions, questionsIsLoaded } from "./questionsData";
import { inlineClinicalData } from "@/lib/inline-clinical-data";
import type { ClinicalDataBlock, Question, QuestionFigure } from "@/types/question";
import { examGroups, type ExamGroup } from "./groups";
import StatsView from "./StatsView";
import { AppearanceButton, useAppearance } from "./appearance";
import { NotePanel, hasNote, loadNotes, persistNotes, type NoteData, type NotesMap } from "./NotePanel";

declare const __BUILD_DATE__: string;
type Mode = "study" | "test";
type Tab = "today" | "library" | "sessions" | "more";
type AnswerState = "correct" | "incorrect" | "revealed" | "unkeyed";
type ListFilter = "correct" | "incorrect" | "answered" | "notanswered" | "marked" | "note";
interface Session {
  id: string; examId: string; examLabel: string; subCat: string; mode: Mode;
  random: boolean; questionIds: number[]; currentIndex: number;
  progress: Record<number, { selected: string; state: AnswerState }>;
  marked: number[]; status: "active" | "completed"; updatedAt: string; fromSearch?: boolean;
}
const KEY = "picu_exams_sessions_v1";
let byIdCache: Map<number, Question> | null = null;
const getById = () => {
  if (!byIdCache) byIdCache = new Map(getAllQuestions().map((q) => [q.id, q]));
  return byIdCache;
};
const shuffle = <T,>(a: T[]) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const answeredCount = (progress: Record<number, { state: AnswerState }>) =>
  Object.values(progress).filter((p) => p.state === "correct" || p.state === "incorrect").length;
const revealedCount = (progress: Record<number, { state: AnswerState }>) =>
  Object.values(progress).filter((p) => p.state === "revealed" || p.state === "unkeyed").length;
const seriesKey = (q: Question) => {
  const fig = q.visuals?.question?.[0]?.src || q.visuals?.explanation?.[0]?.src || q.images?.[0] || "";
  return fig ? `fig:${fig}` : `stem:${(q.scenario || "").slice(0, 60)}`;
};
const shuffleSeries = (qs: Question[]) => {
  const blocks: Question[][] = [];
  for (const q of qs) {
    const last = blocks[blocks.length - 1];
    if (last && seriesKey(last[0]) === seriesKey(q)) last.push(q);
    else blocks.push([q]);
  }
  return shuffle(blocks).flat();
};

const asset = (src: string) => src.replace(/^\/?PICUMCQBANK\//, "").replace(/^\//, "./");
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

function loadSessions(): Session[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]") as Session[];
    // Legacy cleanup: search used to create flagged pseudo-sessions; they are not real sessions.
    return Array.isArray(list) ? list.filter((s) => !s.fromSearch) : [];
  } catch { return []; }
}

/* ---------- source identity: gradient + icon per source ---------- */
/* Sajjad's palette: royal blue + gold only */
const PALETTES: [string, string][] = [
  ["#0b3d91", "#1565d8"], ["#071633", "#0b3d91"], ["#104a9e", "#1b74e4"],
  ["#0a2a5e", "#1256b8"], ["#0d448f", "#2b7de0"], ["#081f47", "#0f4c9c"],
  ["#123f7d", "#1a66c9"], ["#0a3573", "#0e5ac2"], ["#0b3d91", "#c9a227"],
  ["#071633", "#1559b3"],
];
const ICONS = [HeartPulse, Brain, Stethoscope, Activity, Zap, GraduationCap, Layers, Sparkles, BookOpen, Target];
function sourceMeta(id: string) {
  if (id === "master-2017-2026")
    return { grad: "linear-gradient(135deg, #071633, #8a6d1c 55%, #c9a227)", a: "#071633", b: "#c9a227", Icon: Crown };
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b] = PALETTES[h % PALETTES.length];
  return { grad: `linear-gradient(135deg, ${a}, ${b})`, a, b, Icon: ICONS[h % ICONS.length] };
}

/* ---------- animated primitives ---------- */
function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const [n, setN] = useState(0);
  const raf = useRef<number>();
  useEffect(() => {
    const t0 = performance.now(), dur = 1100;
    const tick = (t: number) => {
      const p = Math.min((t - t0) / dur, 1);
      setN(Math.round(value * (1 - Math.pow(1 - p, 4))));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current!);
  }, [value]);
  return <>{n.toLocaleString()}{suffix}</>;
}

function Ring({ value, size = 132, stroke = 13, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => { const t = setTimeout(() => setShown(value), 120); return () => clearTimeout(t); }, [value]);
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <defs>
          <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2b7de0" /><stop offset="55%" stopColor="#0b3d91" /><stop offset="100%" stopColor="#c9a227" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-fill" strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={c - (c * Math.min(shown, 100)) / 100} />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

const stagger = (i: number) => ({ animationDelay: `${Math.min(i * 70, 560)}ms` } as React.CSSProperties);

export default function App() {
  const [tab, setTab] = useState<Tab>("today");
  const [statsOpen, setStatsOpen] = useState(() => /[?&#]stats\b/.test(location.search + location.hash));
  useEffect(() => {
    const check = () => { if (/[?&#]stats\b/.test(location.search + location.hash)) setStatsOpen(true); };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  const [sessions, setSessions] = useState<Session[]>(loadSessions);
  const [dataLoaded, setDataLoaded] = useState(questionsIsLoaded());
  useEffect(() => { loadAllQuestions().then(() => { byIdCache = null; searchCache = null; setDataLoaded(true); }); }, []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [searchView, setSearchView] = useState<Session | null>(null);
  const [setup, setSetup] = useState<ExamGroup | null>(null);
  const [query, setQuery] = useState("");
  const [installOpen, setInstallOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Search UI state lives here (not inside GlobalSearch) so it survives the
  // search screen unmounting while a result is open in the transient viewer:
  // Back from a search result returns to the same query, results and scroll.
  const [searchState, setSearchState] = useState<SearchState>({ input: "", filter: "all", limit: 100, scroll: 0 });
  const patchSearchState = (p: Partial<SearchState>) =>
    setSearchState((prev) => ({ ...prev, ...p }));
  const appearance = useAppearance("picu_exams");
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(sessions)); }, [sessions]);
  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    if (!standalone && !localStorage.getItem("picu_exams_install_dismissed")) {
      const t = setTimeout(() => setInstallOpen(true), 900);
      return () => clearTimeout(t);
    }
  }, []);

  const counts = useMemo(() => new Map(examGroups.map((g) => [g.id, getAllQuestions().filter(g.match).length])), [dataLoaded]);
  const active = sessions.find((s) => s.id === activeId) || null;
  const stats = useMemo(() => {
    let answered = 0, correct = 0;
    const seen = new Set<number>();
    sessions.forEach((s) => Object.entries(s.progress).forEach(([id, p]) => {
      if (seen.has(+id)) return; seen.add(+id);
      if (p.state === "correct" || p.state === "incorrect") { answered++; if (p.state === "correct") correct++; }
    }));
    const days = new Set(sessions.map((s) => s.updatedAt.slice(0, 10)));
    return { answered, correct, accuracy: pct(correct, answered), activeDays: days.size };
  }, [sessions]);

  const start = (group: ExamGroup, subCat: string, mode: Mode, random: boolean) => {
    let qs = getAllQuestions().filter(group.match);
    if (subCat !== "all") qs = qs.filter((q) => q.category === subCat);
    if (random) qs = shuffleSeries(qs);
    const s: Session = {
      id: `s-${Date.now()}`, examId: group.id, examLabel: group.label, subCat, mode, random,
      questionIds: qs.map((q) => q.id), currentIndex: 0, progress: {}, marked: [],
      status: "active", updatedAt: new Date().toISOString(),
    };
    setSessions((prev) => [s, ...prev]); setActiveId(s.id); setSetup(null);
  };
  const patch = (id: string, p: Partial<Session>) =>
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, ...p, updatedAt: new Date().toISOString() } : s)));
  const patchSearchView = (p: Partial<Session>) =>
    setSearchView((prev) => (prev ? { ...prev, ...p } : prev));
  const openSearchResult = (group: ExamGroup, questionId: number) => {
    const qs = getAllQuestions().filter(group.match);
    const idx = Math.max(qs.findIndex((q) => q.id === questionId), 0);
    // Search is look-up only: a transient in-memory viewer, never a session.
    // It is not added to the sessions store, so it never appears in the session
    // list, the Continue card, or any session-derived counts.
    const s: Session = {
      id: "search-view", examId: group.id, examLabel: group.label, subCat: "all", mode: "study", random: false,
      questionIds: qs.map((q) => q.id), currentIndex: idx, progress: {}, marked: [],
      status: "active", updatedAt: new Date().toISOString(),
    };
    setSearchOpen(false); setSearchView(s);
  };

  if (statsOpen) return <StatsView close={() => setStatsOpen(false)} />;
  if (!dataLoaded)
    return <div className="app"><main className="screen"><div className="empty">Loading exams…</div></main></div>;
  if (searchView) return <Quiz session={searchView} patch={patchSearchView} close={() => { setSearchView(null); setSearchOpen(true); }} />;
  if (active) return <Quiz session={active} patch={(p) => patch(active.id, p)} close={() => setActiveId(null)} />;

  const sections = [...new Set(examGroups.map((g) => g.section))];
  const filtered = examGroups.filter((g) => (g.label + g.description).toLowerCase().includes(query.toLowerCase()));
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const masterGroup = examGroups.find((x) => x.id === "master-2017-2026")!;
  const featured = ["final-2026", "promotion-2026", "final-2025", "promotion-2025"]
    .map((id) => examGroups.find((x) => x.id === id)!).filter(Boolean);
  const continueSessions = [...sessions].filter((s) => s.status === "active")
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  const lastSession = continueSessions[0] || null;
  const lastDone = lastSession ? answeredCount(lastSession.progress) : 0;
  const lastTotal = lastSession ? lastSession.questionIds.length : 0;
  const lastPos = lastSession ? Math.min(lastSession.currentIndex + 1, Math.max(lastTotal, 1)) : 0;
  const tabs = [["today", Home, "Today"], ["library", Library, "Library"], ["sessions", Clock3, "Sessions"], ["more", BookOpen, "More"]] as const;
  const tabIndex = tabs.findIndex(([id]) => id === tab);

  return (
    <div className="app">
      <div className="aurora" aria-hidden><i className="blob b1" /><i className="blob b2" /><i className="blob b3" /></div>
      <main className="screen" key={tab}>
        {tab === "today" && (
          <>
            <header className="hero rise" style={stagger(0)}>
              <div className="hero-top"><p className="eyebrow">{today}</p><div className="header-actions"><AppearanceButton prefix="picu_exams" /><button className="search-fab glass" onClick={() => setSearchOpen(true)} aria-label="Search all questions"><Search size={21} /></button></div></div>
              <h1>Old exams.<br /><span className="grad-text">Real questions.</span></h1>
              <p className="subtitle">PICU Final & Promotion · Master 2017–2026 · offline</p>
              <p className="last-update"><span className="last-update-dot" aria-hidden />Last update: {__BUILD_DATE__}</p>
            </header>

            {lastSession && (
              <button className="continue-card rise" style={{ ...stagger(1), background: sourceMeta(lastSession.examId).grad }}
                onClick={() => setActiveId(lastSession.id)} aria-label={`Continue ${lastSession.examLabel}`}>
                <span className="feature-glow" />
                <span className="continue-play"><Play size={22} fill="currentColor" /></span>
                <span className="continue-copy">
                  <small className="continue-eyebrow">Continue where you left off</small>
                  <strong>{lastSession.examLabel}</strong>
                  <small>Question {lastPos} of {lastTotal.toLocaleString()} · {lastDone.toLocaleString()}/{lastTotal.toLocaleString()} answered</small>
                  <span className="continue-bar"><i style={{ width: `${pct(lastDone, lastTotal)}%` }} /></span>
                </span>
                <span className="continue-go">Resume <ChevronRight size={16} /></span>
              </button>
            )}

            <section className="hero-card rise" style={stagger(1)}>
              <Ring value={stats.accuracy}>
                <strong><CountUp value={stats.accuracy} suffix="%" /></strong>
                <small>Accuracy</small>
              </Ring>
              <div className="hero-copy">
                <h2>{stats.answered ? "Keep the momentum" : "Start your review"}</h2>
                <p>{stats.answered
                  ? `${stats.correct} correct of ${stats.answered} answered. Pick up where you left off.`
                  : "Final and Promotion exam questions as recalled, with the exam answer for each."}</p>
                <button className="pill-btn" onClick={() => (lastSession ? setActiveId(lastSession.id) : setTab("library"))}>
                  <Play size={15} fill="currentColor" /> {lastSession ? "Continue" : "Practice now"}
                </button>
              </div>
            </section>

            <div className="stat-grid">
              {[
                { icon: <Layers size={19} />, v: getAllQuestions().length, label: "Questions", tint: "#0b3d91" },
                { icon: <ListChecks size={19} />, v: stats.answered, label: "Answered", tint: "#c9a227" },
                { icon: <Flame size={19} />, v: stats.activeDays, label: "Active days", tint: "#1559b3" },
              ].map((s, i) => (
                <div className="stat glass rise" key={s.label} style={stagger(2 + i)}>
                  <span className="stat-icon" style={{ background: s.tint }}>{s.icon}</span>
                  <strong><CountUp value={s.v} /></strong><small>{s.label}</small>
                </div>
              ))}
            </div>


            <h3 className="section-title rise" style={stagger(7)}>Master</h3>
            <button className="master-card rise" style={{ ...stagger(8), background: sourceMeta(masterGroup.id).grad }}
              onClick={() => setSetup(masterGroup)}>
              <span className="feature-glow" />
              <span className="master-icon"><Crown size={30} /></span>
              <span className="master-copy">
                <strong>Master 2017–2026 · {(counts.get(masterGroup.id) || 0).toLocaleString()} questions</strong>
                <small>{masterGroup.description}</small>
              </span>
              <span className="master-go">Start <ChevronRight size={16} /></span>
            </button>

            <h3 className="section-title rise" style={stagger(9)}>Featured exams</h3>
            <div className="featured-scroll rise" style={stagger(10)}>
              {featured.map((g) => {
                const m = sourceMeta(g.id);
                return (
                  <button key={g.id} className="feature-card" style={{ background: m.grad }} onClick={() => setSetup(g)}>
                    <span className="feature-glow" />
                    <span className="feature-icon"><m.Icon size={24} /></span>
                    <strong>{g.label}</strong>
                    <small>{g.description}</small>
                    <span className="feature-count">{(counts.get(g.id) || 0).toLocaleString()} questions <ChevronRight size={14} /></span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {tab === "library" && (
          <>
            <header className="large-title rise" style={stagger(0)}><AppearanceButton prefix="picu_exams" className="aa-in-header" />
              <p className="eyebrow">Final & Promotion</p><h1>Library</h1>
              <p className="subtitle">Start with the Master file, or choose an exam year.</p>
            </header>
            <button className="global-search-bar glass rise" style={stagger(1)} onClick={() => setSearchOpen(true)}>
              <Search size={19} /><span>Search all {getAllQuestions().length.toLocaleString()} questions…</span>
            </button>
            <label className="search glass rise" style={stagger(1)}>
              <Search size={18} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search exams" />
              {query && <button aria-label="Clear" onClick={() => setQuery("")}><X size={16} /></button>}
            </label>
            {sections.map((sec, si) => {
              const items = filtered.filter((g) => g.section === sec && (counts.get(g.id) || 0) > 0);
              if (!items.length) return null;
              return (
                <div key={sec} className="rise" style={stagger(2 + si)}>
                  <h3 className="section-title">{sec}</h3>
                  <div className="grouped glass">
                    {items.map((g) => <GroupRow key={g.id} g={g} count={counts.get(g.id) || 0} onOpen={() => setSetup(g)} />)}
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && <div className="empty"><Search size={34} /><p>No exams match “{query}”.</p></div>}
          </>
        )}

        {tab === "sessions" && (
          <>
            <header className="large-title rise" style={stagger(0)}><AppearanceButton prefix="picu_exams" className="aa-in-header" />
              <p className="eyebrow">Your progress</p><h1>Sessions</h1>
              <p className="subtitle">Saved on this device.</p>
            </header>
            {sessions.length === 0
              ? <div className="empty rise" style={stagger(1)}><span className="empty-icon"><Clock3 size={30} /></span><p>No sessions yet.<br />Start one from the Library.</p>
                  <button className="pill-btn dark" onClick={() => setTab("library")}><Play size={15} fill="currentColor" /> Browse exams</button></div>
              : <div className="grouped glass rise" style={stagger(1)}>{sessions.map((s) => (
                  <SessionRow key={s.id} s={s} onOpen={() => setActiveId(s.id)}
                    onDelete={() => setSessions((p) => p.filter((x) => x.id !== s.id))} />
                ))}</div>}
          </>
        )}

        {tab === "more" && (
          <>
            <header className="large-title rise" style={stagger(0)}><AppearanceButton prefix="picu_exams" className="aa-in-header" />
              <p className="eyebrow">Settings</p><h1>More</h1>
            </header>
            <div className="grouped glass rise" style={stagger(1)}>
              <div className="row static">
                <span className="row-icon" style={{ background: "linear-gradient(135deg,#071633,#0b3d91)" }}><Moon size={18} /></span>
                <span className="row-main"><strong>Appearance</strong><small>{appearance.mode === "system" ? "System" : appearance.mode === "dark" ? "Dark" : "Light"} · text {[85,92,100,110,120][appearance.step]}%</small></span>
                <AppearanceButton prefix="picu_exams" />
                </div>
              <div className="row static">
                <span className="row-icon" style={{ background: "linear-gradient(135deg,#0b3d91,#2b7de0)" }}><GraduationCap size={18} /></span>
                <span className="row-main"><strong>PICU Exams</strong><small>For education and exam preparation only — not medical advice.</small></span>
              </div>
              <button className="row" onClick={() => setInstallOpen(true)}>
                <span className="row-icon" style={{ background: "linear-gradient(135deg,#071633,#c9a227)" }}><Smartphone size={18} /></span>
                <span className="row-main"><strong>Install the app</strong><small>Add PICU Exams to your Home Screen.</small></span>
                <ChevronRight size={17} className="chev" />
              </button>
              <div className="row static">
                <span className="row-icon" style={{ background: "linear-gradient(135deg,#8a6d1c,#c9a227)" }}><Activity size={18} /></span>
                <span className="row-main"><strong>Privacy</strong><small>No accounts. Anonymous visit counts only. Progress stays on your device.</small></span>
              </div>
            </div>
          </>
        )}
      </main>

      {statsOpen && <StatsView close={() => setStatsOpen(false)} />}
      {searchOpen && <GlobalSearch close={() => setSearchOpen(false)} open={openSearchResult} state={searchState} onState={patchSearchState} />}

      <nav className="tabbar" aria-label="Main">
        <span className="tab-pill" style={{ transform: `translateX(${tabIndex * 100}%)` }} />
        {tabs.map(([id, Icon, label]) => (
          <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)} aria-label={label}>
            <Icon size={23} strokeWidth={tab === id ? 2.4 : 1.9} /><span>{label}</span>
          </button>
        ))}
      </nav>

      {setup && <SetupSheet group={setup} close={() => setSetup(null)} start={start} />}
      {installOpen && <InstallSheet close={() => { localStorage.setItem("picu_exams_install_dismissed", "1"); setInstallOpen(false); }} />}
    </div>
  );
}



/* Strip any leading source/category metadata line embedded in scenario text
   (e.g. "PREP 2026 - BLOCK 1 · PREP 2026 — ICU BLOCK 1"), never real stem. */
function cleanScenario(raw?: string): string {
  let s = (raw || "").trim();
  for (let i = 0; i < 3; i++) {
    const m = s.match(/^([^\n]{8,180}?)(?:\n+|\s{2,})([\s\S]+)$/);
    // inline form: "<META> · <META> A 6-month-old ..." on one line
    const inline = s.match(/^([A-Z][A-Z0-9 ,\-\u2014\u2013/&()]{8,140}?\u00b7\s*[A-Z][A-Z0-9 ,\-\u2014\u2013/&()]{4,140}?)\s+(?=(?:A|An|The)\s+\d)/);
    if (inline && /(PREP|PICU|BLOCK|SOURCE|QUESTION|FINAL|PROMOTION|MASTER|PDF)/.test(inline[1])) {
      const rest = s.slice(inline[0].length).trim();
      if (rest.length > 40) { s = rest; continue; }
    }
    if (!m) break;
    const head = m[1].trim(), rest = m[2].trim();
    const letters = head.replace(/[^A-Za-z]/g, "");
    const upperRatio = letters ? (head.replace(/[^A-Z]/g, "").length / letters.length) : 0;
    const isMeta = upperRatio > 0.85 && /(\u00b7|SOURCE|PDF PAGES|QUESTION\s*\d|BLOCK\s*\d|PREP|PICU|FINAL|PROMOTION|MASTER)/.test(head);
    if (isMeta && rest.length > 40) { s = rest; continue; }
    break;
  }
  return s;
}

/* ---------- global search ---------- */
const searchGroups = examGroups.filter((g) => g.section !== "Collections");
let searchCache: { home: Map<number, { group: ExamGroup; num: number }>; index: SearchEntry[] } | null = null;
type SearchEntry = {
  q: Question;
  home: { group: ExamGroup; num: number } | undefined;
  hay: string;
};
function buildSearch() {
  if (searchCache) return searchCache;
  const home = new Map<number, { group: ExamGroup; num: number }>();
  for (const g of searchGroups) {
    getAllQuestions().filter(g.match).forEach((q, i) => {
      if (!home.has(q.id)) home.set(q.id, { group: g, num: i + 1 });
    });
  }
  const index = getAllQuestions().map((q) => ({
    q,
    home: home.get(q.id),
  hay: [q.title, q.displayScenario || q.scenario, ...Object.values(q.choices || {}),
    q.correctAnswerText || "", q.explanation || "", q.category, q.source || ""]
    .join(" \n ").toLowerCase(),
  }));
  searchCache = { home, index };
  return searchCache;
}

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const esc = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(${esc.join("|")})`, "ig"));
  return <>{parts.map((part, i) =>
    terms.some((t) => part.toLowerCase() === t) ? <mark key={i}>{part}</mark> : part)}</>;
}

function snippetFor(q: Question, terms: string[]) {
  const fields = [q.displayScenario || q.scenario, q.title,
    ...Object.values(q.choices || {}), q.explanation || ""].filter(Boolean) as string[];
  for (const f of fields) {
    const low = f.toLowerCase();
    const at = Math.min(...terms.map((t) => { const i = low.indexOf(t); return i < 0 ? Infinity : i; }));
    if (at !== Infinity) {
      const clean = f.replace(/\s+/g, " ").trim();
      const pos = clean.toLowerCase().indexOf(terms.find((t) => low.includes(t))!);
      const from = Math.max(pos - 70, 0), to = Math.min(pos + 130, clean.length);
      return `${from > 0 ? "…" : ""}${clean.slice(from, to)}${to < clean.length ? "…" : ""}`;
    }
  }
  return (fields[0] || "").replace(/\s+/g, " ").slice(0, 180);
}

type SearchState = { input: string; filter: string; limit: number; scroll: number };

function GlobalSearch({ close, open, state, onState }: { close: () => void; open: (g: ExamGroup, id: number) => void; state: SearchState; onState: (p: Partial<SearchState>) => void }) {
  const input = state.input;
  const setInput = (v: string) => onState({ input: v });
  const filter = state.filter;
  const setFilter = (v: string) => onState({ filter: v });
  const limit = state.limit;
  const setLimit = (v: number | ((n: number) => number)) =>
    onState({ limit: typeof v === "function" ? (v as (n: number) => number)(state.limit) : v });
  const [term, setTerm] = useState(() => state.input.trim().toLowerCase());
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!state.input) inputRef.current?.focus(); }, []);
  // Restore the results scroll position when returning from an opened result.
  useEffect(() => {
    if (state.scroll <= 0) return;
    const el = screenRef.current;
    if (!el) return;
    const raf = requestAnimationFrame(() => { el.scrollTop = state.scroll; });
    const t = setTimeout(() => { el.scrollTop = state.scroll; }, 180);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setTerm(input.trim().toLowerCase()), 150);
    return () => clearTimeout(t);
  }, [input]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [close]);

  const terms = term.split(/\s+/).filter((t) => t.length >= 2);
  const results = useMemo(() => {
    if (!terms.length) return [];
    const searchIndex = buildSearch().index;
    const matched: typeof searchIndex = [];
    for (const e of searchIndex) {
      if (!e.home) continue;
      if (filter !== "all" && e.home.group.id !== filter) continue;
      if (terms.every((t) => e.hay.includes(t))) matched.push(e);
    }
    // Dedupe the same question appearing in several sources (Master first):
    // same recorded answer + one scenario containing the other (Master stems
    // carry an extra topic header line the source versions lack).
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const ansKey = (q: (typeof searchIndex)[number]["q"]) =>
      norm(q.correctAnswerText || Object.values(q.choices || {}).join(" "));
    const rank = (e: (typeof searchIndex)[number]) => (e.home!.group.id === "master-2017-2026" ? 0 : 1);
    const groups = new Map<string, typeof matched>();
    for (const e of matched) {
      const k = ansKey(e.q);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(e);
    }
    const out: typeof matched = [];
    for (const g of groups.values()) {
      const kept: typeof matched = [];
      for (const e of [...g].sort((a, b) => rank(a) - rank(b))) {
        const sc = norm(e.q.displayScenario || e.q.scenario || e.q.title || "");
        const dup = kept.findIndex((k) => {
          const ks = norm(k.q.displayScenario || k.q.scenario || k.q.title || "");
          return sc.length >= 25 && ks.length >= 25 && (ks.includes(sc) || sc.includes(ks));
        });
        if (dup < 0) kept.push(e);
      }
      out.push(...kept);
    }
    return out.sort((a, b) => rank(a) - rank(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, filter]);
  const prevTermFilter = useRef(`${term}|${filter}`);
  useEffect(() => {
    const k = `${term}|${filter}`;
    if (prevTermFilter.current !== k) { prevTermFilter.current = k; setLimit(100); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, filter]);
  const shown = results.slice(0, limit);

  return (
    <div className="search-screen" ref={screenRef}>
      <div className="aurora" aria-hidden><i className="blob b1" /><i className="blob b2" /><i className="blob b3" /></div>
      <div className="search-inner">
        <header className="search-head">
          <button className="icon-btn glass" onClick={close} aria-label="Close search"><ChevronLeft size={22} /></button>
          <div>
            <h1>Search questions</h1>
            <p className="subtitle">{getAllQuestions().length.toLocaleString()} questions · stem, options & explanations</p>
          </div>
        </header>
        <label className="search glass search-big">
          <Search size={20} />
          <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)}
            placeholder="Try ECMO, sepsis, PEEP…" inputMode="search" enterKeyHint="search" />
          {input && <button aria-label="Clear" onClick={() => setInput("")}><X size={16} /></button>}
        </label>
        <div className="filter-chips">
          <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>All</button>
          {searchGroups.map((g) => (
            <button key={g.id} className={filter === g.id ? "active" : ""} onClick={() => setFilter(g.id)}>{g.label}</button>
          ))}
        </div>

        {!terms.length ? (
          <div className="empty">
            <span className="empty-icon"><Search size={30} /></span>
            <p>Type a word or part of a question.<br />Results appear as you type.</p>
            <div className="suggest-chips">
              {["ECMO", "sepsis", "PEEP", "DKA", "shock", "ventilation"].map((w) => (
                <button key={w} onClick={() => setInput(w)}>{w}</button>
              ))}
            </div>
          </div>
        ) : results.length === 0 ? (
          <div className="empty"><Search size={34} /><p>No questions match “{input.trim()}”{filter !== "all" ? " in this source" : ""}.</p></div>
        ) : (
          <>
            <p className="search-count">{results.length.toLocaleString()} result{results.length === 1 ? "" : "s"}
              {results.length > shown.length ? ` · showing ${shown.length}` : ""}</p>
            <div className="search-results">
              {shown.map(({ q, home }) => {
                const m = sourceMeta(home!.group.id);
                return (
                  <button key={q.id} className="search-result glass" onClick={() => { onState({ scroll: screenRef.current?.scrollTop ?? 0 }); open(home!.group, q.id); }}>
                    <span className="row-icon" style={{ background: m.grad }}><m.Icon size={17} /></span>
                    <span className="search-result-main">
                      <span className="search-result-meta">{home!.group.label} · Question {home!.num}</span>
                      <span className="search-result-snippet"><Highlight text={snippetFor(q, terms)} terms={terms} /></span>
                    </span>
                    <ChevronRight size={17} className="chev" />
                  </button>
                );
              })}
            </div>
            {results.length > shown.length && (
              <button className="ghost search-more" onClick={() => setLimit((n) => n + 100)}>
                Show more results ({(results.length - shown.length).toLocaleString()} more)
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function GroupRow({ g, count, onOpen }: { g: ExamGroup; count: number; onOpen: () => void }) {
  const m = sourceMeta(g.id);
  return (
    <button className="row" onClick={onOpen}>
      <span className="row-icon" style={{ background: m.grad }}><m.Icon size={18} /></span>
      <span className="row-main"><strong>{g.label}</strong><small>{g.description}</small></span>
      <span className="count">{count.toLocaleString()}</span><ChevronRight size={17} className="chev" />
    </button>
  );
}
function SessionRow({ s, onOpen, onDelete }: { s: Session; onOpen: () => void; onDelete?: () => void }) {
  const done = answeredCount(s.progress);
  const revealedN = revealedCount(s.progress);
  const m = sourceMeta(s.examId);
  return (
    <div className="row-wrap">
      <button className="row grow" onClick={onOpen}>
        <span className="row-icon" style={{ background: s.status === "completed" ? "linear-gradient(135deg,#a8841f,#e6c65c)" : m.grad }}>
          {s.status === "completed" ? <Trophy size={18} /> : <Play size={18} fill="currentColor" />}
        </span>
        <span className="row-main">
          <strong>{s.examLabel}</strong>
          <small>{s.mode === "study" ? "Practice" : "Test"} · {done}/{s.questionIds.length} answered{revealedN ? ` · ${revealedN} revealed` : ""}{s.status === "completed" ? " · Completed · tap to review" : ""}</small>
          <span className="mini-bar"><i style={{ width: `${pct(done, s.questionIds.length)}%` }} /></span>
        </span>
        <ChevronRight size={17} className="chev" />
      </button>
      {onDelete && <button className="delete" aria-label="Delete session" onClick={onDelete}><Trash2 size={18} /></button>}
    </div>
  );
}


function InstallSheet({ close }: { close: () => void }) {
  const [closing, setClosing] = useState(false);
  const [deferred, setDeferred] = useState<any>(null);
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  useEffect(() => {
    const h = (e: any) => { e.preventDefault(); setDeferred(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  const dismiss = () => { setClosing(true); setTimeout(close, 260); };
  const steps = isIOS
    ? [
        { icon: <Share size={19} />, title: "Tap Share", text: "In Safari, tap the Share button in the toolbar." },
        { icon: <Plus size={19} />, title: "Add to Home Screen", text: "Scroll down and choose “Add to Home Screen”." },
        { icon: <Check size={19} />, title: "Tap Add", text: "The gold E icon appears on your Home Screen — full-screen, offline." },
      ]
    : isAndroid
    ? [
        { icon: <MoreVertical size={19} />, title: "Open the browser menu", text: "In Chrome, tap the ⋮ menu at the top right." },
        { icon: <Download size={19} />, title: "Install app", text: "Choose “Install app” or “Add to Home screen”." },
        { icon: <Check size={19} />, title: "Confirm", text: "The gold E icon appears on your Home Screen — full-screen, offline." },
      ]
    : [
        { icon: <Smartphone size={19} />, title: "Open on your phone", text: "Open this link in Safari (iPhone) or Chrome (Android)." },
        { icon: <Share size={19} />, title: "Add to Home Screen", text: "iPhone: Share → Add to Home Screen. Android: menu → Install app." },
        { icon: <Check size={19} />, title: "Done", text: "It opens full-screen from its own icon and works offline." },
      ];
  return (
    <div className={`sheet-backdrop ${closing ? "closing" : ""}`} onClick={dismiss}>
      <div className="sheet install-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <img className="install-icon" src="./icons/icon-192.png" alt="PICU Exams icon" />
        <h2>Install PICU Exams</h2>
        <p className="subtitle install-sub">Keep it on your Home Screen — one tap, full-screen, works offline.</p>
        <div className="install-steps">
          {steps.map((st, i) => (
            <div className="install-step rise" key={st.title} style={stagger(i)}>
              <span className="install-step-icon">{st.icon}</span>
              <span className="row-main"><strong>{i + 1}. {st.title}</strong><small>{st.text}</small></span>
            </div>
          ))}
        </div>
        {deferred && (
          <button className="primary" onClick={async () => { deferred.prompt(); await deferred.userChoice; dismiss(); }}>
            <Download size={17} /> Install now
          </button>
        )}
        <button className={deferred ? "ghost" : "primary"} onClick={dismiss}>{deferred ? "Not now" : "Got it"}</button>
      </div>
    </div>
  );
}

function SetupSheet({ group, close, start }: { group: ExamGroup; close: () => void; start: (g: ExamGroup, sub: string, m: Mode, r: boolean) => void }) {
  const [mode, setMode] = useState<Mode>("study");
  const [random, setRandom] = useState(false);
  const [subCat, setSubCat] = useState("all");
  const [closing, setClosing] = useState(false);
  const subs = useMemo(() => {
    if (!group.subCategoryPrefix) return [];
    return [...new Set(getAllQuestions().filter(group.match).map((q) => q.category))].sort();
  }, [group]);
  const count = getAllQuestions().filter(group.match).filter((q) => subCat === "all" || q.category === subCat).length;
  const m = sourceMeta(group.id);
  const dismiss = () => { setClosing(true); setTimeout(close, 260); };
  return (
    <div className={`sheet-backdrop ${closing ? "closing" : ""}`} onClick={dismiss}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <span className="sheet-icon" style={{ background: m.grad }}><m.Icon size={26} /></span>
          <div><h2>{group.label}</h2><p className="subtitle">{group.description}</p></div>
        </div>
        <div className="segmented">
          <span className="seg-pill" style={{ transform: mode === "test" ? "translateX(100%)" : "none" }} />
          <button className={mode === "study" ? "active" : ""} onClick={() => setMode("study")}>Practice</button>
          <button className={mode === "test" ? "active" : ""} onClick={() => setMode("test")}>Test</button>
        </div>
        <p className="hint" key={mode}>{mode === "study" ? "See the explanation after each answer." : "Answer first, review explanations as you go."}</p>
        <button className="toggle-row" onClick={() => setRandom(!random)}>
          <span><Shuffle size={18} /> Shuffle questions</span>
          <span className={`switch ${random ? "on" : ""}`}><i /></span>
        </button>
        {subs.length > 1 && (
          <div className="chips">
            <button className={subCat === "all" ? "active" : ""} onClick={() => setSubCat("all")}>All</button>
            {subs.map((s) => <button key={s} className={subCat === s ? "active" : ""} onClick={() => setSubCat(s)}>{s.replace(group.subCategoryPrefix!, "").replace(/^[\s\-–:]+/, "") || s}</button>)}
          </div>
        )}
        <button className="primary" disabled={!count} onClick={() => start(group, subCat, mode, random)}>
          <Play size={17} fill="currentColor" /> Start · {count.toLocaleString()} questions
        </button>
        <button className="ghost" onClick={dismiss}>Cancel</button>
      </div>
    </div>
  );
}

function Quiz({ session, patch, close }: { session: Session; patch: (p: Partial<Session>) => void; close: () => void }) {
  const questions = session.questionIds.map((id) => getById().get(id)).filter(Boolean) as Question[];
  const [index, setIndex] = useState(Math.min(session.currentIndex, Math.max(questions.length - 1, 0)));
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [summary, setSummary] = useState(session.status === "completed");
  const [review, setReview] = useState<null | "incorrect" | "marked" | "all">(null);
  const [rPos, setRPos] = useState(0);
  const [rListOpen, setRListOpen] = useState(false);
  const [showList, setShowList] = useState(false);
  const [listQuery, setListQuery] = useState("");
  const [listFilters, setListFilters] = useState<ListFilter[]>([]);
  const [notes, setNotes] = useState<NotesMap>(loadNotes);
  const [noteOpen, setNoteOpen] = useState(false);
  const saveNote = useCallback((qid: number, note: NoteData) => {
    setNotes((prev) => {
      const next = { ...prev };
      if (hasNote(note)) next[qid] = note; else delete next[qid];
      persistNotes(next);
      return next;
    });
  }, []);
  const listRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<HTMLButtonElement>(null);
  const [dir, setDir] = useState(1);
  const q = questions[index];

  useEffect(() => {
    if (showList) {
      const t = setTimeout(() => currentRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 80);
      return () => clearTimeout(t);
    }
  }, [showList]);

  useEffect(() => {
    const saved = q ? session.progress[q.id] : undefined;
    setSelected(saved?.selected || null); setRevealed(!!saved);
    window.scrollTo({ top: 0, behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => {
    if (review) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [rPos, review]);

  if (!q) return <div className="app"><main className="screen"><div className="empty">No questions in this session.</div></main></div>;

  const done = answeredCount(session.progress);
  const revealedN = revealedCount(session.progress);
  const correct = Object.values(session.progress).filter((p) => p.state === "correct").length;
  const marked = session.marked.includes(q.id);

  const toggleListFilter = (f: ListFilter) =>
    setListFilters((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
  const matchesListFilters = (qq: Question) => {
    if (!listFilters.length) return true;
    const st = session.progress[qq.id]?.state;
    const isAnswered = st === "correct" || st === "incorrect";
    return listFilters.every((f) =>
      f === "correct" ? st === "correct"
      : f === "incorrect" ? st === "incorrect"
      : f === "answered" ? isAnswered
      : f === "notanswered" ? !isAnswered
      : f === "marked" ? session.marked.includes(qq.id)
      : hasNote(notes[qq.id + 100000]));
  };
  const listQ = listQuery.trim().toLowerCase();
  const visibleItems = questions
    .map((qq, i) => ({ qq, i }))
    .filter(({ qq, i }) => {
      if (!matchesListFilters(qq)) return false;
      if (!listQ) return true;
      const stem = (cleanScenario(qq.displayScenario || qq.scenario) || qq.title || "").replace(/\s+/g, " ").trim();
      return String(i + 1) === listQ || stem.toLowerCase().includes(listQ) || (qq.title || "").toLowerCase().includes(listQ);
    });

  // Review mode: a read-only, filtered view of a completed session. It never
  // calls patch — the stored session record is read exactly as it was saved.
  const rItems = review
    ? questions.map((qq, i) => ({ qq, i })).filter(({ qq }) =>
        review === "all" ? true
        : review === "incorrect" ? session.progress[qq.id]?.state === "incorrect"
        : session.marked.includes(qq.id))
    : [];

  const record = (sel: string, state: AnswerState) =>
    patch({ progress: { ...session.progress, [q.id]: { selected: sel, state } } });
  const submit = () => {
    if (!selected) return;
    record(selected, q.correctAnswer ? (selected === q.correctAnswer ? "correct" : "incorrect") : "unkeyed");
    setRevealed(true);
  };
  const reveal = () => {
    if (q.correctAnswer) { setSelected(q.correctAnswer); record(q.correctAnswer, "revealed"); }
    else record(selected || "", "unkeyed");
    setRevealed(true);
  };
  const go = (i: number) => { setDir(i >= index ? 1 : -1); setIndex(i); patch({ currentIndex: i }); setShowList(false); };
  const next = () => {
    if (index + 1 >= questions.length) { patch({ status: "completed", currentIndex: index }); setSummary(true); }
    else go(index + 1);
  };


  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (document.body.dataset.lightboxOpen) return;
      if (showList || summary || e.metaKey || e.ctrlKey || e.altKey) return;
      const letters = Object.keys(q.choices);
      const k = e.key.toLowerCase();
      if (review) {
        if (noteOpen) { if (e.key === "Escape") setNoteOpen(false); return; }
        if (rListOpen) { if (e.key === "Escape") setRListOpen(false); return; }
        if (e.key === "ArrowRight") setRPos((p) => Math.min(p + 1, Math.max(rItems.length - 1, 0)));
        else if (e.key === "ArrowLeft") setRPos((p) => Math.max(p - 1, 0));
        else if (e.key === "Escape") { setReview(null); setSummary(true); }
        return;
      }
      if (!revealed && letters.includes(k.toUpperCase())) setSelected(k.toUpperCase());
      else if (!revealed && /^[1-9]$/.test(k) && letters[+k - 1]) setSelected(letters[+k - 1]);
      else if (e.key === "Enter") { e.preventDefault(); revealed ? next() : submit(); }
      else if (e.key === "ArrowRight" && revealed) next();
      else if (e.key === "ArrowLeft" && index > 0) go(index - 1);
      else if (k === "r" && !revealed) reveal();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  if (summary) {
    const wrong = Object.values(session.progress).filter((p) => p.state === "incorrect").length;
    const flagged = session.marked.filter((id) => session.questionIds.includes(id)).length;
    const score = pct(correct, correct + wrong);
    const startReview = (f: "incorrect" | "marked" | "all") => { setReview(f); setRPos(0); setRListOpen(false); setSummary(false); };
    return (
      <div className="app">
        <div className="aurora" aria-hidden><i className="blob b1" /><i className="blob b2" /><i className="blob b3" /></div>
        <main className="screen summary">
          <div className="trophy rise"><Trophy size={42} /></div>
          <h1 className="rise" style={stagger(1)}>Session complete</h1>
          <p className="subtitle rise" style={stagger(2)}>{session.examLabel}</p>
          <div className="summary-ring rise" style={stagger(3)}>
            <Ring value={score} size={190} stroke={16}>
              <strong className="big"><CountUp value={score} suffix="%" /></strong><small>Score</small>
            </Ring>
          </div>
          <div className="stat-grid">
            {[
              { icon: <Check size={19} />, v: correct, label: "Correct", tint: "#c9a227" },
              { icon: <X size={19} />, v: wrong, label: "Incorrect", tint: "#b04a44" },
              { icon: <ListChecks size={19} />, v: done, label: "Answered", tint: "#0b3d91" },
            ].map((s, i) => (
              <div className="stat glass rise" key={s.label} style={stagger(4 + i)}>
                <span className="stat-icon" style={{ background: s.tint }}>{s.icon}</span>
                <strong><CountUp value={s.v} /></strong><small>{s.label}</small>
              </div>
            ))}
          </div>
          {wrong > 0 && (
            <button className="secondary glass rise" style={stagger(7)} onClick={() => startReview("incorrect")}>
              <X size={17} /> Review incorrect · {wrong}
            </button>
          )}
          {flagged > 0 && (
            <button className="secondary glass rise" style={stagger(8)} onClick={() => startReview("marked")}>
              <Bookmark size={17} /> Review flagged · {flagged}
            </button>
          )}
          <button className="secondary glass rise" style={stagger(9)} onClick={() => startReview("all")}>
            <List size={17} /> Review all questions · {questions.length}
          </button>
          <button className="primary rise" style={stagger(10)} onClick={() => { patch({ progress: {}, currentIndex: 0, status: "active" }); setSummary(false); setIndex(0); }}>
            <RotateCcw size={17} /> Restart session
          </button>
          <button className="ghost rise" style={stagger(11)} onClick={close}>Done</button>
        </main>
      </div>
    );
  }

  if (review) {
    const exitReview = () => { setReview(null); setRListOpen(false); setNoteOpen(false); setSummary(true); };
    if (!rItems.length) {
      return (
        <div className="app"><main className="screen"><div className="empty">
          <p>Nothing to review in this category.</p>
          <button className="primary" onClick={exitReview}>Back to results</button>
        </div></main></div>
      );
    }
    const pos = Math.min(rPos, rItems.length - 1);
    const { qq: rq, i: rIndex } = rItems[pos];
    const rp = session.progress[rq.id];
    const rSelected = rp?.selected || null;
    const rWasCorrect = !!rq.correctAnswer && rSelected === rq.correctAnswer;
    const rFigures: QuestionFigure[] = [
      ...(rq.visuals?.question || []),
      ...(rq.images || []).map((src, i) => ({ src, label: `Figure ${i + 1}`, caption: "" })),
    ];
    const rExpFigures = rq.visuals?.explanation || [];
    const rClinical = rq.clinicalData?.length ? rq.clinicalData : (inlineClinicalData as any)[rq.id] || [];
    const rNoChoices = !Object.keys(rq.choices).length;
    const rMarked = session.marked.includes(rq.id);
    const rLabel = review === "incorrect" ? "Incorrect answers" : review === "marked" ? "Flagged questions" : "All questions";
    const rStateChip = !rp ? "Not answered"
      : rp.state === "correct" ? "You got it right"
      : rp.state === "incorrect" ? "You got it wrong"
      : rp.state === "revealed" ? "Answer revealed" : "No keyed answer";
    return (
      <div className="app quiz">
        <header className="quiz-nav glass-bar">
          <button className="icon-btn" onClick={exitReview} aria-label="Back to results"><X size={19} /></button>
          <button className="quiz-title" onClick={() => setRListOpen(true)}>
            <strong>Review · {rLabel}</strong><small>{pos + 1} of {rItems.length} · {session.examLabel}</small>
          </button>
          <button className="icon-btn" onClick={() => setRListOpen(true)} aria-label="Review list"><List size={20} /></button>
          <span className={`icon-btn ${rMarked ? "marked" : ""}`} aria-label={rMarked ? "Flagged question" : "Not flagged"}>
            <Bookmark size={19} fill={rMarked ? "currentColor" : "none"} />
          </span>
        </header>
        <div className="progress"><i style={{ width: `${pct(pos + 1, rItems.length)}%` }} /></div>

        <main className="screen quiz-screen">
          <div key={rq.id} className="q-enter">
            <div className="q-head"><AppearanceButton prefix="picu_exams" className="aa-in-qhead" />
              <span className="q-chip">Question {(rq.title.match(/\bQ\s?(\d+)\b/i)?.[1]) || rIndex + 1}</span>
              <span className="q-chip">{rStateChip}</span>
            </div>
            <p className="scenario">{cleanScenario(rq.displayScenario || rq.scenario)}</p>
            {rClinical.map((b: ClinicalDataBlock, i: number) => <DataTable key={i} block={b} />)}
            <Figures figures={rFigures} />
            {rNoChoices && <p className="hint">As recalled — options were not fully recorded for this item.</p>}

            <div className="choices">
              {Object.entries(rq.choices).map(([letter, text]) => {
                const isCorrect = rq.correctAnswer === letter;
                const isWrong = rSelected === letter && !!rq.correctAnswer && rq.correctAnswer !== letter;
                return (
                  <button key={letter} disabled
                    className={`choice glass ${rSelected === letter ? "selected" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""} ${!isCorrect && !isWrong ? "dim" : ""}`}>
                    <span className="letter">{isCorrect ? <Check size={16} strokeWidth={3} /> : isWrong ? <X size={16} strokeWidth={3} /> : letter}</span>
                    <span className="choice-text">{text}</span>
                  </button>
                );
              })}
            </div>

            <section className={`explanation glass ${rWasCorrect ? "good" : ""}`}>
              <div className="exp-head">
                <span className="exp-badge">{rWasCorrect ? <Check size={18} strokeWidth={3} /> : <Sparkles size={18} />}</span>
                <h3>{rq.correctAnswerText ? `${rq.correctAnswer ? `Answer ${rq.correctAnswer} — ` : "Exam answer: "}${rq.correctAnswerText}` : "No answer marked in the recall"}</h3>
              </div>
              <p className="appeared-in">{rp
                ? <>Your answer: <strong>{rp.selected || "—"}</strong>{rp.state === "correct" ? " · Correct" : rp.state === "incorrect" ? " · Incorrect" : rp.state === "revealed" ? " · Revealed without answering" : ""}</>
                : "You didn't answer this question."}</p>
              {rq.explanation && <p>{rq.explanation}</p>}
              {(rq.explanationData || []).map((b, i) => <DataTable key={i} block={b} />)}
              <Figures figures={rExpFigures} />
              {!!rq.references?.length && <><h4>References</h4><ul>{rq.references.map((r, i) => <li key={i}>{r}</li>)}</ul></>}
              {!!rq.appearedIn?.length && <p className="appeared-in">Appeared in: {rq.appearedIn.join(" · ")}</p>}
            </section>
          </div>
        </main>

        {!noteOpen && (
          <button className="note-fab" onClick={() => setNoteOpen(true)}
            aria-label={hasNote(notes[rq.id + 100000]) ? "Open my note for this question" : "Add a note to this question"}>
            <StickyNote size={24} />
            {hasNote(notes[rq.id + 100000]) && <i className="note-fab-dot" />}
          </button>
        )}
        {noteOpen && (
          <NotePanel
            key={rq.id}
            qid={rq.id + 100000}
            qLabel={`Question ${(rq.title.match(/\bQ\s?(\d+)\b/i)?.[1]) || rIndex + 1}`}
            initial={notes[rq.id + 100000]}
            onSave={saveNote}
            close={() => setNoteOpen(false)}
          />
        )}

        <footer className="quiz-footer">
          <span className="kbd-hint">← → navigate · Esc back to results</span>
          <button className="icon-btn glass" disabled={pos === 0} onClick={() => setRPos(pos - 1)} aria-label="Previous"><ChevronLeft size={22} /></button>
          {pos + 1 < rItems.length ? (
            <button className="primary grow pop" onClick={() => setRPos(pos + 1)}>Next <ChevronRight size={18} /></button>
          ) : (
            <button className="primary grow pop" onClick={exitReview}>Back to results</button>
          )}
        </footer>

        {rListOpen && (
          <div className="drawer-backdrop" onClick={() => setRListOpen(false)}>
            <aside className="q-drawer" onClick={(e) => e.stopPropagation()} aria-label="Review questions">
              <div className="drawer-head">
                <div>
                  <h2>{rLabel}</h2>
                  <p className="subtitle">{rItems.length} question{rItems.length === 1 ? "" : "s"} · {session.examLabel}</p>
                </div>
                <button className="icon-btn" onClick={() => setRListOpen(false)} aria-label="Close list"><X size={19} /></button>
              </div>
              <div className="drawer-list">
                {rItems.map(({ qq, i }, p) => {
                  const st = session.progress[qq.id]?.state || "";
                  const stem = (cleanScenario(qq.displayScenario || qq.scenario) || qq.title || "").replace(/\s+/g, " ").trim();
                  return (
                    <button key={qq.id} className={`drawer-item ${p === pos ? "current" : ""} ${st}`}
                      onClick={() => { setRPos(p); setRListOpen(false); }}>
                      <span className="drawer-num">{i + 1}</span>
                      <span className="drawer-stem">{stem || qq.title || "Question"}</span>
                      {hasNote(notes[qq.id + 100000]) && <StickyNote size={15} className="drawer-note" aria-label="Has a note" />}
                      {session.marked.includes(qq.id) && <Bookmark size={15} fill="currentColor" className="drawer-flag" />}
                      <i className={`dot ${p === pos ? "current" : st || "todo"}`} />
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        )}
      </div>
    );
  }

  const figures: QuestionFigure[] = [
    ...(q.visuals?.question || []),
    ...(q.images || []).map((src, i) => ({ src, label: `Figure ${i + 1}`, caption: "" })),
  ];
  const explanationFigures = q.visuals?.explanation || [];
  const clinical = q.clinicalData?.length ? q.clinicalData : (inlineClinicalData as any)[q.id] || [];
  const wasCorrect = revealed && selected === q.correctAnswer;

  return (
    <div className="app quiz">
      <header className="quiz-nav glass-bar">
        <button className="icon-btn" onClick={close} aria-label="Close"><X size={19} /></button>
        <button className="quiz-title" onClick={() => setShowList(true)}>
          <strong>{session.examLabel}</strong><small>{index + 1} of {questions.length} · {done} answered{revealedN ? ` · ${revealedN} revealed` : ""}</small>
        </button>
        <button className="icon-btn" onClick={() => setShowList(true)} aria-label="Question list"><List size={20} /></button>
        <button className={`icon-btn ${marked ? "marked" : ""}`} aria-label="Mark question"
          onClick={() => patch({ marked: marked ? session.marked.filter((id) => id !== q.id) : [...session.marked, q.id] })}>
          <Bookmark size={19} fill={marked ? "currentColor" : "none"} />
        </button>
      </header>
      <div className="progress"><i style={{ width: `${pct(index + 1, questions.length)}%` }} /></div>

      <main className="screen quiz-screen">
        <div key={q.id} className={dir >= 0 ? "q-enter" : "q-enter back"}>
          <div className="q-head"><AppearanceButton prefix="picu_exams" className="aa-in-qhead" />
            <span className="q-chip">Question {(q.title.match(/\bQ\s?(\d+)\b/i)?.[1]) || index + 1}</span>
          </div>
          <p className="scenario">{cleanScenario(q.displayScenario || q.scenario)}</p>
          {clinical.map((b: ClinicalDataBlock, i: number) => <DataTable key={i} block={b} />)}
          <Figures figures={figures} />
          {!Object.keys(q.choices).length && <p className="hint">As recalled — options were not fully recorded for this item. Think of your answer, then reveal.</p>}

          <div className="choices">
            {Object.entries(q.choices).map(([letter, text], i) => {
              const isCorrect = revealed && q.correctAnswer === letter;
              const isWrong = revealed && selected === letter && q.correctAnswer && q.correctAnswer !== letter;
              return (
                <button key={letter} disabled={revealed} style={stagger(i)}
                  className={`choice glass ${selected === letter ? "selected" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "wrong shake" : ""} ${revealed && !isCorrect && !isWrong ? "dim" : ""}`}
                  onClick={() => setSelected(letter)}>
                  <span className="letter">{isCorrect ? <Check size={16} strokeWidth={3} /> : isWrong ? <X size={16} strokeWidth={3} /> : letter}</span>
                  <span className="choice-text">{text}</span>
                </button>
              );
            })}
          </div>

          {revealed && (
            <section className={`explanation glass ${wasCorrect ? "good" : ""}`}>
              <div className="exp-head">
                <span className="exp-badge">{wasCorrect ? <Check size={18} strokeWidth={3} /> : <Sparkles size={18} />}</span>
                <h3>{q.correctAnswerText ? `${q.correctAnswer ? `Answer ${q.correctAnswer} — ` : "Exam answer: "}${q.correctAnswerText}` : "No answer marked in the recall"}</h3>
              </div>
              {q.explanation && <p>{q.explanation}</p>}
              {(q.explanationData || []).map((b, i) => <DataTable key={i} block={b} />)}
              <Figures figures={explanationFigures} />
              {!!q.references?.length && <><h4>References</h4><ul>{q.references.map((r, i) => <li key={i}>{r}</li>)}</ul></>}
              {!!q.appearedIn?.length && <p className="appeared-in">Appeared in: {q.appearedIn.join(" · ")}</p>}
            </section>
          )}
        </div>
      </main>

      {!noteOpen && (
        <button className="note-fab" onClick={() => setNoteOpen(true)}
          aria-label={hasNote(notes[q.id + 100000]) ? "Open my note for this question" : "Add a note to this question"}>
          <StickyNote size={24} />
          {hasNote(notes[q.id + 100000]) && <i className="note-fab-dot" />}
        </button>
      )}
      {noteOpen && (
        <NotePanel
          key={q.id}
          qid={q.id + 100000}
          qLabel={`Question ${(q.title.match(/\bQ\s?(\d+)\b/i)?.[1]) || index + 1}`}
          initial={notes[q.id + 100000]}
          onSave={saveNote}
          close={() => setNoteOpen(false)}
        />
      )}

      <footer className="quiz-footer">
        <span className="kbd-hint">A–E select · Enter check / next · ← → navigate</span>
        <button className="icon-btn glass" disabled={index === 0} onClick={() => go(index - 1)} aria-label="Previous"><ChevronLeft size={22} /></button>
        {!revealed ? (
          <>
            {Object.keys(q.choices).length ? (<>
            <button className="secondary glass" onClick={reveal}>Reveal</button>
            <button className="primary grow" disabled={!selected} onClick={submit}>Check answer</button></>)
            : <button className="primary grow" onClick={reveal}>Reveal exam answer</button>}
          </>
        ) : (
          <button className="primary grow pop" onClick={next}>{index + 1 >= questions.length ? "Finish" : "Next question"} <ChevronRight size={18} /></button>
        )}
      </footer>

      {showList && (
        <div className="drawer-backdrop" onClick={() => setShowList(false)}>
          <aside className="q-drawer" onClick={(e) => e.stopPropagation()} aria-label="Question list">
            <div className="drawer-head">
              <div>
                <h2>Questions</h2>
                <p className="subtitle">{done} of {questions.length} answered{revealedN ? ` · ${revealedN} revealed` : ""}</p>
              </div>
              <button className="icon-btn" onClick={() => setShowList(false)} aria-label="Close list"><X size={19} /></button>
            </div>
            <label className="drawer-search">
              <Search size={16} />
              <input value={listQuery} onChange={(e) => setListQuery(e.target.value)}
                placeholder="Go to number or search…" inputMode="search" />
              {listQuery && <button aria-label="Clear" onClick={() => setListQuery("")}><X size={15} /></button>}
            </label>
            <div className="drawer-legend" role="group" aria-label="Filter questions">
              <span className="legend-static"><i className="dot current" />Current</span>
              <button type="button" className={`filter-chip ${listFilters.includes("correct") ? "active" : ""}`}
                aria-pressed={listFilters.includes("correct")} onClick={() => toggleListFilter("correct")}>
                <i className="dot correct" />Correct</button>
              <button type="button" className={`filter-chip ${listFilters.includes("incorrect") ? "active" : ""}`}
                aria-pressed={listFilters.includes("incorrect")} onClick={() => toggleListFilter("incorrect")}>
                <i className="dot incorrect" />Incorrect</button>
              <button type="button" className={`filter-chip ${listFilters.includes("answered") ? "active" : ""}`}
                aria-pressed={listFilters.includes("answered")} onClick={() => toggleListFilter("answered")}>
                <i className="dot answered" />Answered</button>
              <button type="button" className={`filter-chip ${listFilters.includes("notanswered") ? "active" : ""}`}
                aria-pressed={listFilters.includes("notanswered")} onClick={() => toggleListFilter("notanswered")}>
                <i className="dot notanswered" />Not answered</button>
              <button type="button" className={`filter-chip ${listFilters.includes("marked") ? "active" : ""}`}
                aria-pressed={listFilters.includes("marked")} onClick={() => toggleListFilter("marked")}>
                <Bookmark size={12} fill="currentColor" />Marked</button>
              <button type="button" className={`filter-chip ${listFilters.includes("note") ? "active" : ""}`}
                aria-pressed={listFilters.includes("note")} onClick={() => toggleListFilter("note")}>
                <StickyNote size={12} />Note</button>
              {listFilters.length > 0 && (
                <button type="button" className="filter-chip clear" onClick={() => setListFilters([])}>
                  <X size={12} />Clear all</button>
              )}
            </div>
            {listFilters.length > 0 && (
              <p className="drawer-filter-count">{visibleItems.length} of {questions.length} questions match</p>
            )}
            <div className="drawer-list" ref={listRef}>
              {visibleItems.map(({ qq, i }) => {
                const p = session.progress[qq.id];
                const stem = (cleanScenario(qq.displayScenario || qq.scenario) || qq.title || "").replace(/\s+/g, " ").trim();
                const status = p?.state || "";
                return (
                  <button key={qq.id} ref={i === index ? currentRef : undefined}
                    className={`drawer-item ${i === index ? "current" : ""} ${status}`}
                    onClick={() => go(i)}>
                    <span className="drawer-num">{i + 1}</span>
                    <span className="drawer-stem">{stem || qq.title || "Question"}</span>
                    {hasNote(notes[qq.id + 100000]) && <StickyNote size={15} className="drawer-note" aria-label="Has a note" />}
                    {session.marked.includes(qq.id) && <Bookmark size={15} fill="currentColor" className="drawer-flag" />}
                    <i className={`dot ${i === index ? "current" : status || "todo"}`} />
                  </button>
                );
              })}
              {visibleItems.length === 0 && (
                <p className="drawer-empty">{listFilters.length
                  ? "No questions match the selected filters."
                  : <>No question matches “{listQuery}”.</>}</p>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function Figures({ figures }: { figures: QuestionFigure[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!figures.length) return null;
  return (
    <div className="figures">
      {figures.map((f, i) => (
        <figure key={i} className="glass">
          <button type="button" className="figure-zoom" onClick={() => setOpen(i)}
            aria-label={`Enlarge image${f.caption ? `: ${f.caption}` : f.label ? `: ${f.label}` : ""}`}>
            <img src={asset(f.src)} alt={f.caption || f.label || ""} loading="lazy" />
            <span className="figure-zoom-badge" aria-hidden><Maximize2 size={15} /></span>
          </button>
          {(f.label || f.caption) && <figcaption>{[f.label, f.caption].filter(Boolean).join(" — ")}</figcaption>}
        </figure>
      ))}
      {open !== null && (
        <ImageLightbox figures={figures} index={open} setIndex={setOpen} close={() => setOpen(null)} />
      )}
    </div>
  );
}

function ImageLightbox({ figures, index, setIndex, close }: {
  figures: QuestionFigure[]; index: number; setIndex: (i: number) => void; close: () => void;
}) {
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; startX: number; startY: number; pinchDist: number; pinchScale: number; lastTap: number; downAt: number; lastToggle: number }>(
    { moved: 0, startX: 0, startY: 0, pinchDist: 0, pinchScale: 1, lastTap: 0, downAt: 0, lastToggle: 0 });
  const f = figures[index];
  const many = figures.length > 1;

  const clampPan = useCallback((s: number, x: number, y: number) => {
    const stage = stageRef.current, img = imgRef.current;
    if (!stage || !img || s <= 1) return { x: 0, y: 0 };
    const maxX = Math.max(0, (img.offsetWidth * s - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * s - stage.clientHeight) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  }, []);
  const applyZoom = useCallback((s: number, x = tx, y = ty) => {
    const ns = Math.min(5, Math.max(1, s));
    const p = clampPan(ns, ns <= 1 ? 0 : x, ns <= 1 ? 0 : y);
    setScale(ns); setTx(p.x); setTy(p.y);
  }, [clampPan, tx, ty]);
  const reset = useCallback(() => { setScale(1); setTx(0); setTy(0); }, []);
  const go = useCallback((d: number) => {
    if (!many) return;
    reset(); setIndex((index + d + figures.length) % figures.length);
  }, [figures.length, index, many, reset, setIndex]);

  useEffect(() => { reset(); }, [index, reset]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.dataset.lightboxOpen = "1";
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "+" || e.key === "=") applyZoom(scale * 1.3);
      else if (e.key === "-") applyZoom(scale / 1.3);
    };
    window.addEventListener("keydown", h, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      delete document.body.dataset.lightboxOpen;
      window.removeEventListener("keydown", h, true);
    };
  }, [applyZoom, close, go, scale]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      applyZoom(scale * Math.exp(-e.deltaY * 0.0016));
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [applyZoom, scale]);

  const onPointerDown = (e: React.PointerEvent) => {
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (pointers.current.size === 1) { g.moved = 0; g.startX = e.clientX; g.startY = e.clientY; g.downAt = Date.now(); }
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.pinchDist = Math.hypot(a.x - b.x, a.y - b.y); g.pinchScale = scale; g.moved = 99;
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (g.pinchDist > 0) applyZoom(g.pinchScale * (dist / g.pinchDist));
      return;
    }
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    g.moved += Math.abs(dx) + Math.abs(dy);
    if (scale > 1 && g.moved > 2) {
      const p = clampPan(scale, tx + dx, ty + dy); setTx(p.x); setTy(p.y);
    }
  };
  const endPointer = (e: React.PointerEvent) => {
    const wasPinch = pointers.current.size >= 2;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) return;
    const g = gesture.current;
    const totalDx = e.clientX - g.startX;
    if (!wasPinch && scale <= 1 && many && Math.abs(totalDx) > 60 && g.moved > 60) { go(totalDx < 0 ? 1 : -1); return; }
    // double-tap (touch/pen; mouse uses dblclick)
    if (!wasPinch && e.pointerType !== "mouse" && g.moved < 12 && Date.now() - g.downAt < 350
        && (e.target as HTMLElement).tagName === "IMG") {
      const now = Date.now();
      if (now - g.lastTap < 320) { applyZoom(scale > 1 ? 1 : 2.5); g.lastTap = 0; g.lastToggle = now; }
      else g.lastTap = now;
    }
  };
  const onStageClick = (e: React.MouseEvent) => {
    if (e.target === stageRef.current && gesture.current.moved < 12) close();
  };

  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true"
      aria-label={f.caption || f.label || "Image viewer"}>
      <div className="lightbox-bar">
        <span className="lightbox-caption">{[f.label, f.caption].filter(Boolean).join(" — ") || "Image"}</span>
        {many && <span className="lightbox-count">{index + 1} / {figures.length}</span>}
        <button type="button" className="lightbox-btn" aria-label="Zoom out" onClick={() => applyZoom(scale / 1.4)}><Minus size={19} /></button>
        <button type="button" className="lightbox-btn" aria-label="Zoom in" onClick={() => applyZoom(scale * 1.4)}><Plus size={19} /></button>
        <button type="button" className="lightbox-btn lightbox-close" aria-label="Close image viewer" onClick={close}><X size={20} /></button>
      </div>
      <div className="lightbox-stage" ref={stageRef} onClick={onStageClick}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={endPointer} onPointerCancel={endPointer}
        onDoubleClick={(e) => { if (Date.now() - gesture.current.lastToggle > 600 && (e.target as HTMLElement).tagName === "IMG") applyZoom(scale > 1 ? 1 : 2.5); }}>
        <div className="lightbox-matte" style={{ transform: `translate(${tx}px, ${ty}px) scale(${scale})` }}>
          <img ref={imgRef} src={asset(f.src)} alt={f.caption || f.label || ""} draggable={false} />
        </div>
      </div>
      {many && (
        <>
          <button type="button" className="lightbox-nav prev" aria-label="Previous image" onClick={() => go(-1)}><ChevronLeft size={26} /></button>
          <button type="button" className="lightbox-nav next" aria-label="Next image" onClick={() => go(1)}><ChevronRight size={26} /></button>
        </>
      )}
      <p className="lightbox-hint">Pinch or double-tap to zoom · drag to pan{many ? " · swipe for next" : ""}</p>
    </div>,
    document.body,
  );
}
function DataTable({ block }: { block: ClinicalDataBlock }) {
  return (
    <div className="data-table glass">
      <h4>{block.title}</h4>
      <div className="table-scroll"><table>
        {block.columns && <thead><tr>{block.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>}
        <tbody>{block.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table></div>
    </div>
  );
}
