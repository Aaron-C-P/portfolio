import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Pause, Play, X } from "lucide-react";
import { Spider } from "@/components/studio/Spider";
import { AppTile, ResumeStudioIcon } from "@/components/studio/AppIcon";
import { brand, projects } from "@/data/studio";

const WEBBER_URL = "https://webber-beryl.vercel.app/";
const shown = ["chef-hudsons-christmas-cakes", "errands", "egzit", "the-webber"].map((s) => projects.find((p) => p.slug === s)).filter((p): p is (typeof projects)[number] => !!p && !!p.image);

const SEEN = "intro-seen-v2";

interface Scene {
  key: string;
  kicker: string;
  title: string;
  lines: string[];
}

// Fewer scenes, fewer words: each one is a single idea someone can read and take in.
const SCENES: Scene[] = [
  { key: "hello", kicker: "Hello", title: brand.name, lines: ["Technology and digital solutions, built in Jamaica for the world."] },
  { key: "do", kicker: "What I do", title: "Websites, apps and data", lines: ["Sites and ordering systems for small businesses", "Dashboards that turn numbers into decisions", "Automation that saves hours every week"] },
  { key: "work", kicker: "Recent work", title: "Built and shipped", lines: [] },
  { key: "new", kicker: "New this year", title: "Two tools you can use today", lines: ["The Webber: describe a business, get a website", "Résumé Studio: a résumé that looks good and reads well to hiring systems"] },
  { key: "end", kicker: "Let’s talk", title: "Have something in mind?", lines: ["Have a look around, or try The Webber for free."] },
];

// Reading time: a calm base plus time per word, so longer scenes stay up longer.
const words = (s: Scene) => [s.kicker, s.title, ...s.lines].join(" ").split(/\s+/).length + (s.key === "work" ? 12 : 0);
const durationOf = (s: Scene) => Math.max(5500, 2600 + words(s) * 320);

const ease = [0.22, 0.7, 0.2, 1] as const;

/**
 * The opening on the home page: five short scenes the viewer can read at their own pace. Each scene stays up for its
 * reading time, and the viewer can go back, pause, move on or skip (buttons, arrow keys, space, Esc). It plays once
 * per browser session and can be replayed from the home page. With reduced motion it does not advance on its own.
 */
export const MovieIntro = ({ force }: { force: boolean }) => {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return force || !sessionStorage.getItem(SEEN);
    } catch {
      return force;
    }
  });
  const [i, setI] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const last = i === SCENES.length - 1;
  const ms = durationOf(SCENES[i]);
  const auto = !reduce && !paused && !last;

  const close = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN, "1");
    } catch {
      /* private mode: it just plays again next time */
    }
    setOpen(false);
  }, []);
  const go = useCallback((n: number) => {
    setI(Math.max(0, Math.min(SCENES.length - 1, n)));
    setElapsed(0);
  }, []);

  // The clock only runs while the scene is on screen, not paused, and the tab is visible.
  useEffect(() => {
    if (!open || !auto) return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setElapsed((e) => e + 100);
    }, 100);
    return () => clearInterval(t);
  }, [open, auto, i]);
  useEffect(() => {
    if (elapsed >= ms && !last) go(i + 1);
  }, [elapsed, ms, last, i, go]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(i + 1);
      else if (e.key === "ArrowLeft") go(i - 1);
      else if (e.key === " " && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = prev;
    };
  }, [open, close, go, i]);

  if (!open) return null;
  const sc = SCENES[i];
  const lineDelay = (n: number) => (reduce ? 0 : 0.7 + n * 0.45);

  // A portal to <body>: the page-transition wrapper is transformed, which would otherwise trap a fixed overlay inside it.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Introduction" style={{ zIndex: 2147483000 }} className="fixed inset-0 overflow-clip bg-[#07050f] text-white">
      <style>{`
        @keyframes ivdrift{0%,100%{transform:translate3d(0,0,0) scale(1)}50%{transform:translate3d(6%,4%,0) scale(1.08)}}
        .iv-blob{position:absolute;border-radius:50%;filter:blur(80px);opacity:.45;animation:ivdrift 24s ease-in-out infinite}
        @media (prefers-reduced-motion:reduce){.iv-blob{animation:none}}
      `}</style>
      <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="iv-blob" style={{ width: "48vmax", height: "48vmax", left: "-12vmax", top: "-14vmax", background: "#6d28d9" }} />
        <div className="iv-blob" style={{ width: "40vmax", height: "40vmax", right: "-12vmax", bottom: "-16vmax", background: "#c026d3", animationDelay: "-12s", opacity: 0.3 }} />
        <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_45%,transparent,rgba(7,5,15,.85))]" />
      </div>

      <div className="absolute inset-x-0 top-0 bottom-20 z-10 flex flex-col items-center overflow-y-auto px-6 py-8 text-center">
        <div className="my-auto" />
        <AnimatePresence mode="wait">
          <motion.div
            key={sc.key}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.9, ease } }}
            exit={{ opacity: 0, y: reduce ? 0 : -12, filter: "blur(4px)", transition: { duration: 0.45, ease } }}
            className="max-w-2xl"
            aria-live="polite"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-violet-300">{sc.kicker}</p>
            <h2 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-6xl">{sc.title}</h2>

            {sc.key === "work" && (
              <div className="mx-auto mt-8 grid max-w-lg grid-cols-4 gap-3">
                {shown.map((p, n) => (
                  <motion.figure key={p.slug} initial={{ opacity: 0, y: reduce ? 0 : 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: lineDelay(n), duration: 0.8, ease }}>
                    <img src={p.image ?? ""} alt="" className="aspect-[4/5] w-full rounded-xl border border-white/15 object-cover object-top shadow-xl" />
                    <figcaption className="mt-2 text-xs leading-snug text-white/80 sm:text-sm">{p.name}</figcaption>
                  </motion.figure>
                ))}
              </div>
            )}

            {sc.key === "new" && (
              <div className="mx-auto mt-7 flex items-center justify-center gap-5">
                {[<ResumeStudioIcon key="r" className="h-9 w-9 text-white" />, <Spider key="w" className="h-9 w-9" />].map((ic, n) => (
                  <motion.div key={n} initial={{ opacity: 0, scale: reduce ? 1 : 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4 + n * 0.3, duration: 0.7, ease }}>
                    <AppTile tone={n === 0 ? "violet" : "amber"} size="h-16 w-16">{ic}</AppTile>
                  </motion.div>
                ))}
              </div>
            )}

            {sc.lines.length > 0 && (
              <ul className="mt-6 space-y-2 text-lg leading-relaxed text-white/80 sm:text-xl">
                {sc.lines.map((l, n) => (
                  <motion.li key={l} initial={{ opacity: 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: lineDelay(n), duration: 0.7, ease }}>{l}</motion.li>
                ))}
              </ul>
            )}

            {last && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.1, duration: 0.6 }} className="mt-9 flex flex-wrap justify-center gap-3">
                <button onClick={close} autoFocus className="btn-primary">Enter the site <ArrowRight className="h-4 w-4" /></button>
                <a href={WEBBER_URL} target="_blank" rel="noopener noreferrer" onClick={close} className="btn-ghost">Try The Webber</a>
              </motion.div>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="my-auto" />
      </div>

      <div className="absolute inset-x-0 bottom-0 z-20 px-5 pb-5 pt-3">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous" className="grid h-10 w-10 place-items-center rounded-full border border-white/25 text-white/80 hover:text-white disabled:opacity-30"><ArrowLeft className="h-4 w-4" /></button>
          <div className="flex flex-1 gap-1.5" role="group" aria-label={`Scene ${i + 1} of ${SCENES.length}`}>
            {SCENES.map((s, n) => (
              <button key={s.key} onClick={() => go(n)} aria-label={`Go to: ${s.kicker}`} className="group h-6 flex-1 py-2.5">
                <span className="block h-1 overflow-hidden rounded-full bg-white/20">
                  <span className="block h-full rounded-full bg-violet-300" style={{ width: n < i ? "100%" : n > i ? "0%" : last ? "100%" : `${Math.min(100, (elapsed / ms) * 100)}%`, transition: "width .1s linear" }} />
                </span>
              </button>
            ))}
          </div>
          {!last && (
            <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"} className="grid h-10 w-10 place-items-center rounded-full border border-white/25 text-white/80 hover:text-white">
              {paused || reduce ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
          {!last && <button onClick={() => go(i + 1)} aria-label="Next" className="grid h-10 w-10 place-items-center rounded-full bg-white text-[#07050f] hover:bg-violet-100"><ArrowRight className="h-4 w-4" /></button>}
          <button onClick={close} aria-label="Skip intro" className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm text-white/70 hover:text-white"><X className="h-4 w-4" /><span className="hidden sm:inline">Skip</span></button>
        </div>
        {reduce && !last && <p className="mt-2 text-center text-xs text-white/50">Use the arrow to move on.</p>}
      </div>
    </div>,
    document.body,
  );
};

/** A small button for the home page that plays the intro again. */
export const ReplayIntro = ({ onReplay }: { onReplay: () => void }) => (
  <button onClick={onReplay} className="inline-flex items-center gap-1.5 text-sm text-soft underline hover:text-fg"><Play className="h-3.5 w-3.5" /> Replay the intro</button>
);
