import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Pause, Play, X } from "lucide-react";
import { Spider } from "@/components/studio/Spider";
import coverFront from "@/assets/book/cover-front.webp";
import heroPhoto from "@/assets/portfolio/aaron-hero.png";
import { AppTile, ResumeStudioIcon } from "@/components/studio/AppIcon";
import { brand, projects } from "@/data/studio";
import { BOOK_IMAGES, BookOnStage, BookStage, BookTrailer, SoundButton } from "@/components/studio/BookTrailer";
import { getScore } from "@/lib/bookScore";
import { FloatingShot } from "@/components/studio/Intro3D";
import { book, bookOnSale, bookWhere } from "@/data/book";

const WEBBER_URL = "https://webber-beryl.vercel.app/";
const bySlug = (s: string) => projects.find((p) => p.slug === s)?.image ?? null;
const shown = ["chef-hudsons-christmas-cakes", "errands", "egzit", "the-webber"].map((s) => projects.find((p) => p.slug === s)).filter((p): p is (typeof projects)[number] => !!p && !!p.image);

const SEEN = "intro-seen-v4"; // v4: the book scene and music; everyone sees the intro once more
const SERIF = { fontFamily: "'Playfair Display', Georgia, serif" };

interface Scene {
  key: string;
  kicker: string;
  title: string;
  lines: string[];
  bg: string | null;
}

// Six scenes (the book second), one idea each, laid out like a magazine cover: a full photo, a big serif headline, a few short lines.
// The book scene stands on the book's own set (BookStage) instead of a photo.
const SCENES: Scene[] = [
  { key: "hello", kicker: "Hello", title: brand.name, lines: ["Technology and digital solutions, built in Jamaica for the world."], bg: bySlug("chef-hudsons-christmas-cakes") },
  { key: "book", kicker: "My book", title: "Gentle Architect", lines: ["The Lonely Build: a memoir about becoming the architect of your own life.", bookOnSale() ? `Out now ${bookWhere()}.` : "Coming soon to Amazon and Kindle."], bg: null },
  { key: "do", kicker: "What I do", title: "Websites, apps and data", lines: ["Sites and ordering systems for small businesses", "Dashboards that turn numbers into decisions", "Automation that saves hours every week"], bg: bySlug("errands") },
  { key: "work", kicker: "Recent work", title: "Built and shipped", lines: [], bg: bySlug("egzit") },
  { key: "new", kicker: "New this year", title: "Two tools you can use today", lines: ["The Webber: describe a business, get a website", "Résumé Studio: a résumé that looks good and reads well to hiring systems"], bg: bySlug("the-webber") },
  { key: "end", kicker: "Let’s talk", title: "Have something in mind?", lines: ["Have a look around, or try The Webber for free."], bg: bySlug("chef-hudsons-christmas-cakes") },
];

// Reading time: a calm base plus time per word, so longer scenes stay up longer.
const words = (s: Scene) => [s.kicker, s.title, ...s.lines].join(" ").split(/\s+/).length + (s.key === "work" ? 12 : 0);
const durationOf = (s: Scene) => Math.max(5500, 2600 + words(s) * 320);
const LOADER_MS = 1900;

const ease = [0.22, 0.7, 0.2, 1] as const;
const pad = (n: number) => String(n).padStart(2, "0");

/** A headline that rises word by word out of a mask, the way fashion sites reveal their cover lines. */
const MaskedTitle = ({ text, reduce }: { text: string; reduce: boolean | null }) => (
  <h2 style={{ ...SERIF, perspective: "700px" }} className="text-[2.6rem] font-medium leading-[1.05] tracking-tight text-white sm:text-7xl">
    {text.split(" ").map((w, n) => (
      <span key={n} className="mr-[0.25em] -mb-[0.18em] inline-block overflow-hidden pb-[0.18em] align-bottom">
        <motion.span className="inline-block origin-bottom" style={{ textShadow: "0 6px 18px rgba(0,0,0,.45)" }} initial={{ y: reduce ? 0 : "105%", rotateX: reduce ? 0 : -75, opacity: reduce ? 0 : 1 }} animate={{ y: 0, rotateX: 0, opacity: 1 }} transition={{ delay: reduce ? 0 : 0.25 + n * 0.09, duration: 0.9, ease }}>
          {w}
        </motion.span>
      </span>
    ))}
  </h2>
);

/**
 * The opening on the home page. A short monogram loader opens like a curtain onto five editorial scenes, each a full photo
 * with a slow zoom and a serif headline. Every scene stays up for its reading time, and the viewer can go back, pause, move
 * on or skip (buttons, arrow keys, space, Esc). It plays once per browser session and can be replayed from the home page.
 * With reduced motion there is no loader, zoom or auto-advance.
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
  const [loading, setLoading] = useState(true);
  const [i, setI] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [trailer, setTrailer] = useState(false);
  const last = i === SCENES.length - 1;
  const ms = durationOf(SCENES[i]);
  const auto = !reduce && !paused && !last && !loading;

  const close = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN, "1");
    } catch {
      /* private mode: it just plays again next time */
    }
    getScore().stop();
    setOpen(false);
  }, []);
  const go = useCallback((n: number) => {
    setLoading(false);
    setI(Math.max(0, Math.min(SCENES.length - 1, n)));
    setElapsed(0);
  }, []);

  // Music: browsers only allow sound after a click or key press, so the score starts on the first one in the intro.
  useEffect(() => {
    if (!open) return;
    const score = getScore();
    const begin = () => { if (!score.muted) score.start(); };
    window.addEventListener("pointerdown", begin, { once: true, capture: true });
    window.addEventListener("keydown", begin, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", begin, { capture: true });
      window.removeEventListener("keydown", begin, { capture: true });
      score.stop();
    };
  }, [open]);
  // A soft clunk as each scene opens (the book scene, where the lights come on, gets a full one).
  useEffect(() => {
    if (open && !loading) getScore().hit(SCENES[i].key === "book" ? 1 : 0.45);
  }, [open, loading, i]);

  // Warm the photos while the loader runs, so each scene opens on a sharp image.
  useEffect(() => {
    if (!open) return;
    SCENES.forEach((s) => {
      if (s.bg) new Image().src = s.bg;
    });
    BOOK_IMAGES.forEach((src) => { new Image().src = src; });
    new Image().src = heroPhoto;
    const t = setTimeout(() => setLoading(false), reduce ? 0 : LOADER_MS);
    return () => clearTimeout(t);
  }, [open, reduce]);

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
  const lineDelay = (n: number) => (reduce ? 0 : 0.9 + n * 0.45);

  // A portal to <body>: the page-transition wrapper is transformed, which would otherwise trap a fixed overlay inside it.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Introduction" style={{ zIndex: 2147483000 }} className="fixed inset-0 overflow-clip bg-[#0b0709] text-white">
      <style>{`
        @keyframes ivzoom{from{transform:scale(1.04)}to{transform:scale(1.16)}}
        .iv-kb{animation:ivzoom 14s ease-out forwards}
        @media (prefers-reduced-motion:reduce){.iv-kb{animation:none}}
      `}</style>

      {/* Full-bleed photo with a slow zoom, cross-fading between scenes, under a scrim that keeps the words readable. */}
      <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
        <AnimatePresence>
          {sc.key === "book" && (
            <motion.div key="book-stage" className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 1.4, ease } }} exit={{ opacity: 0, transition: { duration: 1.2 } }}>
              <BookStage>
                <div className="hidden md:block">
                  <BookOnStage ms={durationOf(sc)} size="54vh" side="right" />
                </div>
              </BookStage>
            </motion.div>
          )}
          {sc.bg && (
            <motion.div key={sc.key} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 1.4, ease } }} exit={{ opacity: 0, transition: { duration: 1.2 } }}>
              {/* The photos are screenshots with their own words on them, so they sit out of focus: colour and mood, not text. */}
              <img src={sc.bg} alt="" className="iv-kb h-full w-full object-cover object-top blur-[14px] saturate-[1.15]" />
              {sc.key !== "work" && <FloatingShot src={sc.bg} />}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,7,9,.9)_0%,rgba(11,7,9,.62)_50%,rgba(11,7,9,.3)_100%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(11,7,9,.95)_0%,transparent_45%)]" />
      </div>

      {/* Top bar: monogram and scene count, the way a magazine marks its pages. */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-6 py-5 sm:px-10">
        <span style={SERIF} className="text-xl italic tracking-wide text-white/90">AP</span>
        <span className="flex items-center gap-3"><SoundButton /><span className="font-mono text-xs tracking-[0.3em] text-white/60">{pad(i + 1)} / {pad(SCENES.length)}</span></span>
      </div>

      <div className="absolute inset-x-0 top-14 bottom-20 z-10 flex flex-col overflow-y-auto px-6 sm:px-10">
        <div className="my-auto" />
        <AnimatePresence mode="wait">
          {!loading && (
            <motion.div
              key={sc.key}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.5 } }}
              exit={{ opacity: 0, y: reduce ? 0 : -10, transition: { duration: 0.45, ease } }}
              className="mx-auto w-full max-w-5xl py-6"
              aria-live="polite"
            >
              <motion.p initial={{ opacity: 0, x: reduce ? 0 : -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: reduce ? 0 : 0.1, duration: 0.8, ease }} className="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.4em] text-rose-200">
                <span className="h-px w-10 bg-rose-200/70" />
                {sc.kicker}
              </motion.p>
              <div className="mt-5 max-w-3xl">
                <MaskedTitle text={sc.title} reduce={reduce} />
              </div>

              {sc.key === "work" && (
                <div className="mt-9 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4" style={{ perspective: "900px" }}>
                  {shown.map((p, n) => (
                    <motion.figure key={p.slug} style={{ transformStyle: "preserve-3d" }} whileHover={reduce ? undefined : { rotateY: -12, z: 30 }} initial={{ opacity: 0, y: reduce ? 0 : 24, rotateY: reduce ? 0 : 55 }} animate={{ opacity: 1, y: 0, rotateY: 0 }} transition={{ delay: lineDelay(n), duration: 0.9, ease }}>
                      <div className="overflow-hidden rounded-sm ring-1 ring-white/20">
                        <img src={p.image ?? ""} alt="" className="aspect-[4/5] w-full object-cover object-top" />
                      </div>
                      <figcaption className="mt-2 text-sm leading-snug text-white/85">{p.name}</figcaption>
                    </motion.figure>
                  ))}
                </div>
              )}

              {sc.key === "new" && (
                <div className="mt-8 flex items-center gap-5">
                  {[<ResumeStudioIcon key="r" className="h-9 w-9 text-white" />, <Spider key="w" className="h-9 w-9" />].map((ic, n) => (
                    <motion.div key={n} initial={{ opacity: 0, scale: reduce ? 1 : 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.6 + n * 0.3, duration: 0.7, ease }}>
                      <AppTile tone={n === 0 ? "violet" : "amber"} size="h-16 w-16">{ic}</AppTile>
                    </motion.div>
                  ))}
                </div>
              )}

              {sc.key === "book" && (
                <motion.div initial={{ opacity: 0, x: reduce ? 0 : -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: reduce ? 0 : 0.7, duration: 0.8, ease }} className="mt-6 flex items-center gap-4">
                  <img src={heroPhoto} alt="Aaron Prince, author" className="h-16 w-16 rounded-full object-cover object-top ring-2 ring-amber-300/80 shadow-xl shadow-black/60 sm:h-20 sm:w-20" />
                  <div>
                    <p className="text-xs uppercase tracking-[0.35em] text-white/60">Written by</p>
                    <p style={SERIF} className="text-2xl italic text-white sm:text-3xl">Aaron Prince</p>
                  </div>
                </motion.div>
              )}

              {sc.key === "book" && (
                <motion.img src={coverFront} alt="Front cover of Gentle Architect: The Lonely Build" initial={{ opacity: 0, y: reduce ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.9, ease }} className="mt-6 w-28 rounded-[3px] shadow-2xl shadow-black/70 md:hidden" />
              )}

              {sc.lines.length > 0 && (
                <ul className="mt-7 max-w-2xl space-y-2.5 text-lg leading-relaxed text-white/85 sm:text-xl">
                  {sc.lines.map((l, n) => (
                    <motion.li key={l} initial={{ opacity: 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: lineDelay(n), duration: 0.7, ease }}>{l}</motion.li>
                  ))}
                </ul>
              )}

              {sc.key === "book" && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.6, duration: 0.6 }} className="mt-8 flex flex-wrap gap-3">
                  {book.kindle && <a href={book.kindle} target="_blank" rel="noopener noreferrer" onClick={() => setPaused(true)} className="inline-flex items-center rounded-full bg-amber-300 px-6 py-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#0b0709] hover:bg-amber-200">Buy on Kindle</a>}
                  <button onClick={() => { setPaused(true); setTrailer(true); }} className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#0b0709] hover:bg-amber-100"><Play className="h-4 w-4" /> Watch the trailer</button>
                </motion.div>
              )}

              {last && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.2, duration: 0.6 }} className="mt-10 flex flex-wrap gap-3">
                  <button onClick={close} autoFocus className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#0b0709] hover:bg-rose-100">Enter the site <ArrowRight className="h-4 w-4" /></button>
                  <a href={WEBBER_URL} target="_blank" rel="noopener noreferrer" onClick={close} className="inline-flex items-center rounded-full border border-white/40 px-6 py-3 text-sm font-semibold uppercase tracking-[0.2em] text-white hover:border-white">Try The Webber</a>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="my-auto" />
      </div>

      {/* Controls: hairline progress per scene, plus back, pause, next and skip. */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-6 pb-5 pt-3 sm:px-10">
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <button onClick={() => go(i - 1)} disabled={i === 0 || loading} aria-label="Previous" className="grid h-10 w-10 place-items-center rounded-full border border-white/25 text-white/80 hover:text-white disabled:opacity-30"><ArrowLeft className="h-4 w-4" /></button>
          <div className="flex flex-1 gap-2" role="group" aria-label={`Scene ${i + 1} of ${SCENES.length}`}>
            {SCENES.map((s, n) => (
              <button key={s.key} onClick={() => go(n)} aria-label={`Go to: ${s.kicker}`} className="group h-6 flex-1 py-[11px]">
                <span className="block h-[2px] overflow-hidden bg-white/20 group-hover:bg-white/35">
                  <span className="block h-full bg-white" style={{ width: loading ? "0%" : n < i ? "100%" : n > i ? "0%" : last ? "100%" : `${Math.min(100, (elapsed / ms) * 100)}%`, transition: "width .1s linear" }} />
                </span>
              </button>
            ))}
          </div>
          {!last && (
            <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"} className="grid h-10 w-10 place-items-center rounded-full border border-white/25 text-white/80 hover:text-white">
              {paused || reduce ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
          {!last && <button onClick={() => go(i + 1)} aria-label="Next" className="grid h-10 w-10 place-items-center rounded-full bg-white text-[#0b0709] hover:bg-rose-100"><ArrowRight className="h-4 w-4" /></button>}
          <button onClick={close} aria-label="Skip intro" className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-xs uppercase tracking-[0.2em] text-white/70 hover:text-white"><X className="h-4 w-4" /><span className="hidden sm:inline">Skip</span></button>
        </div>
        {reduce && !last && <p className="mt-2 text-center text-xs text-white/50">Use the arrow to move on.</p>}
      </div>

      {/* Loader: a monogram and a hairline that fills, then the screen opens like a curtain onto the first scene. */}
      <AnimatePresence>
        {loading && !reduce && (
          <motion.div key="loader" className="absolute inset-0 z-30" aria-hidden="true" exit={{ transition: { duration: 1 } }}>
            <motion.div className="absolute inset-x-0 top-0 h-1/2 bg-[#0b0709]" exit={{ y: "-100%", transition: { duration: 1, ease } }} />
            <motion.div className="absolute inset-x-0 bottom-0 h-1/2 bg-[#0b0709]" exit={{ y: "100%", transition: { duration: 1, ease } }} />
            <motion.div className="absolute inset-0 grid place-items-center" exit={{ opacity: 0, transition: { duration: 0.3 } }}>
              <div className="flex flex-col items-center">
                <motion.span style={SERIF} initial={{ opacity: 0, letterSpacing: "0.6em" }} animate={{ opacity: 1, letterSpacing: "0.12em" }} transition={{ duration: 1.3, ease }} className="text-6xl italic text-white sm:text-7xl">
                  AP
                </motion.span>
                <span className="mt-6 block h-px w-40 overflow-hidden bg-white/15">
                  <motion.span className="block h-full bg-rose-200" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: LOADER_MS / 1000 - 0.2, ease: "easeInOut" }} />
                </span>
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4, duration: 0.8 }} className="mt-4 text-[0.65rem] uppercase tracking-[0.5em] text-white/55">
                  Studio · Jamaica
                </motion.span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {trailer && <BookTrailer zIndex={2147483001} ownMusic={false} onClose={() => { setTrailer(false); setPaused(false); }} />}
    </div>,
    document.body,
  );
};

/** A small button for the home page that plays the intro again. */
export const ReplayIntro = ({ onReplay }: { onReplay: () => void }) => (
  <button onClick={onReplay} className="inline-flex items-center gap-1.5 text-sm text-soft underline hover:text-fg"><Play className="h-3.5 w-3.5" /> Replay the intro</button>
);
