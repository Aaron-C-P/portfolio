import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { getScore } from "@/lib/bookScore";
import coverFront from "@/assets/book/cover-front.webp";
import road from "@/assets/book/road.webp";
import alone from "@/assets/book/alone.webp";
import bricks from "@/assets/book/bricks.webp";
import library from "@/assets/book/library.webp";
import { book, bookOnSale, bookWhere } from "@/data/book";
import { Book3D } from "@/components/studio/Intro3D";

/*
 * A cinematic trailer for the book, in the style of a car-reveal intro: letterbox bars, darkness, lights that flicker on,
 * slow detail shots with a light sweep, a push-in on the hero shot and a widely spaced caption.
 * Everything is sharp at any screen size: the detail shots are the book's own chapter illustrations shown near their real
 * size (1351 × 1896), the title and quote are real type, and the dust is drawn at the screen's pixel density.
 */

const SERIF = { fontFamily: "'Playfair Display', Georgia, serif" };
const ease = [0.22, 0.7, 0.2, 1] as const;
const flicker = { opacity: [0, 0.9, 0.15, 1, 0.5, 1] };
const flickerT = { duration: 1.1, times: [0, 0.12, 0.2, 0.36, 0.44, 0.6] };
// Pencil sketches turned into pale lines on a dark blueprint.
const BLUEPRINT = "invert(1) sepia(0.5) hue-rotate(178deg) saturate(1.6) brightness(1) contrast(1.4)";

export const BOOK_IMAGES = [coverFront, road, alone, bricks, library];

/* ---------- shared pieces ---------- */

/** A light band that slides across the frame, like a reflection running along a car's body. */
const Sweep = ({ delay = 0.8, duration = 2.4 }: { delay?: number; duration?: number }) => (
  <motion.div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 z-10 mix-blend-screen"
    style={{ background: "linear-gradient(105deg, transparent 38%, rgba(255,236,210,0.22) 48.5%, rgba(255,255,255,0.42) 50%, rgba(255,236,210,0.22) 51.5%, transparent 62%)" }}
    initial={{ x: "-110%" }}
    animate={{ x: "110%" }}
    transition={{ delay, duration, ease: "easeInOut" }}
  />
);

const Vignette = ({ strength = 0.88 }: { strength?: number }) => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10" style={{ background: `radial-gradient(ellipse at center, transparent 32%, rgba(0,0,0,${strength}) 100%)` }} />
);

/** Floating dust lit by the beams, drawn on a canvas at the screen's pixel density so it stays crisp. */
const Dust = ({ count = 90 }: { count?: number }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let w = 0, h = 0, raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = () => {
      w = c.clientWidth; h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const motes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: 0.4 + Math.random() * 1.6,
      vx: (Math.random() - 0.5) * 0.12, vy: -0.05 - Math.random() * 0.18, a: 0.15 + Math.random() * 0.55, t: Math.random() * 6.28,
    }));
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.t += 0.01; m.x += m.vx + Math.sin(m.t) * 0.08; m.y += m.vy;
        if (m.y < -4) { m.y = h + 4; m.x = Math.random() * w; }
        // brighter inside the two beams
        const lit = Math.max(0, 1 - Math.min(Math.abs(m.x / w - 0.3), Math.abs(m.x / w - 0.7)) * 5);
        ctx.globalAlpha = m.a * (0.35 + lit);
        ctx.fillStyle = "#ffe7c4";
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill();
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("resize", size);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", size); };
  }, [count, reduce]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] h-full w-full" />;
};

/** The front cover with a sheen that runs across it. */
const Cover = ({ sweep = 2.6, className = "" }: { sweep?: number | null; className?: string }) => (
  <div className={`relative aspect-[2/3] h-full overflow-hidden rounded-[3px] shadow-[0_40px_90px_rgba(0,0,0,0.85)] ${className}`}>
    <img src={coverFront} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
    <div aria-hidden="true" className="absolute inset-y-0 left-0 w-[3%] bg-gradient-to-r from-black/35 to-transparent" />
    {sweep !== null && <Sweep delay={sweep} />}
  </div>
);

/**
 * The book's set: a dim library drawn as a blueprint, two light beams, floating dust, fog and a blueprint floor.
 * Used behind the hero shot and end card here, and behind the book scene of the home-page intro.
 */
export const BookStage = ({ children, lights = true, dim = false }: { children?: ReactNode; lights?: boolean; dim?: boolean }) => {
  const reduce = useReducedMotion();
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#05070b]">
      {/* back wall: the library illustration, graded to a dark blueprint, drifting very slowly */}
      <motion.img
        src={library}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover object-[50%_35%]"
        style={{ filter: `${BLUEPRINT} blur(0.6px)`, opacity: dim ? 0.32 : 0.45 }}
        initial={{ scale: 1.12 }}
        animate={{ scale: reduce ? 1.12 : 1.02 }}
        transition={{ duration: 18, ease: "linear" }}
      />
      {/* fog rising from the floor and darkness at the top */}
      <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(5,7,11,0.9) 0%, rgba(5,7,11,0.25) 38%, rgba(5,7,11,0.55) 62%, rgba(5,7,11,0.98) 100%)" }} />
      {/* blueprint floor in perspective */}
      <div
        aria-hidden="true"
        className="absolute inset-x-[-40%] bottom-[-12%] h-[44%] origin-top"
        style={{
          transform: "perspective(700px) rotateX(64deg)",
          backgroundColor: "#060c16",
          backgroundImage: "linear-gradient(rgba(110,170,240,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(110,170,240,0.22) 1px, transparent 1px), linear-gradient(rgba(110,170,240,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(110,170,240,0.08) 1px, transparent 1px)",
          backgroundSize: "120px 120px, 120px 120px, 24px 24px, 24px 24px",
          maskImage: "linear-gradient(to bottom, transparent, black 30%)",
          WebkitMaskImage: "linear-gradient(to bottom, transparent, black 30%)",
        }}
      />
      {/* two beams that clunk on one after the other, then sway a little */}
      {lights &&
        [30, 70].map((left, n) => (
          <motion.div
            key={left}
            aria-hidden="true"
            className="absolute top-0 z-[4] h-[92%] w-[42vw] -translate-x-1/2"
            style={{ left: `${left}%`, background: "linear-gradient(180deg, rgba(255,226,180,0.34), rgba(255,226,180,0.06) 75%, transparent)", clipPath: "polygon(44% 0, 56% 0, 100% 100%, 0 100%)", filter: "blur(6px)" }}
            initial={{ opacity: 0 }}
            animate={reduce ? { opacity: dim ? 0.6 : 1 } : { opacity: [0, 0.9, 0.15, 1, 0.5, 1].map((o) => o * (dim ? 0.6 : 1)) }}
            transition={{ ...flickerT, delay: 0.4 + n * 0.7 }}
          />
        ))}
      {lights && <Dust />}
      {children}
      <Vignette />
    </div>
  );
};

/** The book standing on the set, pushed in slowly, with its reflection on the floor. */
export const BookOnStage = ({ ms = 7000, size = "52vh", side = "center" }: { ms?: number; size?: string; side?: "center" | "right" }) => {
  const reduce = useReducedMotion();
  const right = side === "right";
  return (
    <>
      <div aria-hidden="true" className={`absolute top-[16vh] z-[6] h-[56vh] w-[64vh] -translate-x-1/2 rounded-full bg-amber-200/10 blur-3xl ${right ? "left-[74%]" : "left-1/2"}`} />
      <motion.div
        className={`absolute top-[12vh] z-[7] flex w-fit origin-bottom flex-col items-center ${right ? "right-[10%]" : "inset-x-0 mx-auto"}`}
        initial={{ scale: reduce ? 1 : 0.88, opacity: 0 }}
        animate={{ scale: reduce ? 1 : 1.06, opacity: 1 }}
        transition={{ scale: { duration: ms / 1000, ease: "linear" }, opacity: { delay: 1.2, duration: 1.4 } }}
      >
        <Book3D size={size} cover={<Cover className="!h-full !w-full" />} />
        <div aria-hidden="true" className="flex flex-col justify-end overflow-hidden opacity-25" style={{ height: `calc(${size} * 0.3)`, transform: "scaleY(-1)", maskImage: "linear-gradient(to top, black, transparent 90%)", WebkitMaskImage: "linear-gradient(to top, black, transparent 90%)" }}>
          <div className="shrink-0" style={{ height: size }}><Cover sweep={null} /></div>
        </div>
      </motion.div>
    </>
  );
};

/** Sound on/off. Before the music has started it reads "Sound on" so visitors know there is a score. */
export const SoundButton = ({ className = "" }: { className?: string }) => {
  const score = getScore();
  const [s, setS] = useState({ playing: score.playing, muted: score.muted });
  useEffect(() => score.subscribe(setS), [score]);
  const on = s.playing && !s.muted;
  const click = () => {
    if (!s.playing) { score.setMuted(false); score.start(); }
    else score.setMuted(!s.muted);
  };
  return (
    <button type="button" onClick={click} aria-label={on ? "Turn the music off" : "Turn the music on"} aria-pressed={on} className={`inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold uppercase tracking-widest text-white hover:bg-white/20 ${className}`}>
      {on ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      {!s.playing && <span>Sound on</span>}
    </button>
  );
};

/* ---------- the shots ---------- */

type Shot =
  | { key: string; ms: number; caption: string; kind: "open" | "quote" | "title" | "hero" | "end" }
  | { key: string; ms: number; caption: string; kind: "sketch"; src: string; grade: boolean; pan: [number, number] };

const SHOTS: Shot[] = [
  { key: "open", ms: 2600, caption: "Aaron Prince presents", kind: "open" },
  { key: "road", ms: 4600, caption: "Every life is a build.", kind: "sketch", src: road, grade: true, pan: [58, 84] },
  { key: "alone", ms: 4600, caption: "Some of us build alone.", kind: "sketch", src: alone, grade: false, pan: [45, 72] },
  { key: "bricks", ms: 4400, caption: "Start with the first brick.", kind: "sketch", src: bricks, grade: true, pan: [10, 40] },
  { key: "quote", ms: 5200, caption: "", kind: "quote" },
  { key: "title", ms: 4400, caption: "", kind: "title" },
  { key: "hero", ms: 7200, caption: "Brick by brick. One quiet morning at a time.", kind: "hero" },
  { key: "end", ms: 0, caption: "", kind: "end" },
];

const Caption = ({ text }: { text: string }) =>
  text ? (
    <motion.p
      key={text}
      initial={{ opacity: 0, letterSpacing: "0.7em" }}
      animate={{ opacity: 1, letterSpacing: "0.42em" }}
      exit={{ opacity: 0 }}
      transition={{ delay: 0.6, duration: 1.6, ease }}
      style={{ fontSize: "clamp(0.7rem, 1.6vh + 0.5vw, 1.25rem)", textShadow: "0 2px 18px rgba(0,0,0,0.9)" }}
      className="absolute inset-x-6 bottom-[13vh] z-20 text-center font-light uppercase text-white/90"
    >
      {text}
    </motion.p>
  ) : null;

/** A chapter illustration filling the frame, panning slowly from one height to another. */
const SketchShot = ({ src, grade, pan, ms }: { src: string; grade: boolean; pan: [number, number]; ms: number }) => (
  <motion.div className="absolute inset-0 bg-[#05070b]" initial={{ opacity: 0 }} animate={flicker} transition={flickerT}>
    <motion.img
      src={src}
      alt=""
      draggable={false}
      className="absolute inset-0 h-full w-full object-cover"
      style={{ filter: grade ? BLUEPRINT : "contrast(1.08) saturate(1.1)" }}
      initial={{ objectPosition: `50% ${pan[0]}%`, scale: 1.04 }}
      animate={{ objectPosition: `50% ${pan[1]}%`, scale: 1.1 }}
      transition={{ duration: ms / 1000 + 0.6, ease: "linear" }}
    />
    <Sweep />
    <Vignette />
  </motion.div>
);

const QuoteShot = () => (
  <BookStage lights={false} dim>
    <div className="absolute inset-0 z-[8] grid place-items-center px-8">
      <div className="relative max-w-4xl overflow-hidden text-center">
        <motion.p style={SERIF} initial={{ opacity: 0, y: 14, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ delay: 0.4, duration: 1.8, ease }} className="text-[clamp(1.6rem,4.2vw,3.6rem)] italic leading-tight text-[#f3e3cf]">
          “You are not behind. You are at the beginning.”
        </motion.p>
        <motion.p style={SERIF} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.9, duration: 1.4 }} className="mt-5 text-[clamp(1rem,2.2vw,1.7rem)] italic text-[#d79a8e]">
          And beginnings are not failures—they are foundations.
        </motion.p>
        <Sweep delay={2.2} duration={2.8} />
      </div>
    </div>
  </BookStage>
);

const TitleShot = () => (
  <BookStage lights={false} dim>
    <div className="absolute inset-0 z-[8] grid place-items-center px-6 text-center">
      <motion.div initial={{ scale: 1.25, filter: "blur(14px)", opacity: 0 }} animate={{ scale: 1, filter: "blur(0px)", opacity: 1 }} transition={{ duration: 2.6, ease }} className="relative overflow-hidden">
        <p style={{ ...SERIF, fontWeight: 600 }} className="text-[clamp(2.6rem,9vw,8rem)] leading-[0.95] tracking-tight text-[#f4ead9]">GENTLE<br />ARCHITECT</p>
        <p style={SERIF} className="mt-4 text-[clamp(0.9rem,2.4vw,1.9rem)] font-semibold uppercase tracking-[0.18em] text-[#c0544a]">— The Lonely Build —</p>
        <Sweep delay={2.2} />
      </motion.div>
    </div>
  </BookStage>
);

const EndCard = ({ onReplay, onClose, intro }: { onReplay: () => void; onClose: () => void; intro: boolean }) => (

  <BookStage dim>
    <motion.div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 1.2, ease }} className="mb-6 h-[24vh] min-h-32">
        <Cover sweep={1.4} />
      </motion.div>
      <motion.p style={SERIF} initial={{ opacity: 0, letterSpacing: "0.5em" }} animate={{ opacity: 1, letterSpacing: "0.22em" }} transition={{ duration: 1.8, ease }} className="text-3xl font-medium uppercase sm:text-5xl">
        Gentle Architect
      </motion.p>
      <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.8, duration: 1.2, ease }} className="my-4 h-px w-48 bg-[#c0544a]" />
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 1 }} className="text-xs uppercase tracking-[0.4em] text-white/80 sm:text-base">
        The Lonely Build · Aaron Prince
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2, duration: 1 }} className="mt-8 flex flex-col items-center gap-4">
        <p className="text-xs uppercase tracking-[0.35em] text-amber-200/90">{bookOnSale() ? `Out now ${bookWhere()}` : "Coming soon to Amazon and Kindle"}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {intro && <button type="button" onClick={onClose} className="rounded-full bg-amber-200 px-6 py-2.5 text-sm font-bold text-black hover:bg-amber-100">Start reading</button>}
          {book.kindle && <a href={book.kindle} target="_blank" rel="noopener noreferrer" className="rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black hover:bg-amber-100">Buy on Kindle</a>}
          {book.paperback && <a href={book.paperback} target="_blank" rel="noopener noreferrer" className="rounded-full border border-white/40 px-6 py-2.5 text-sm font-bold hover:bg-white/10">Buy the paperback</a>}
          {!bookOnSale() && <Link to="/contact" onClick={onClose} className="rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black hover:bg-amber-100">Tell me when it’s out</Link>}
          <button type="button" onClick={onReplay} className="inline-flex items-center gap-2 rounded-full border border-white/40 px-6 py-2.5 text-sm font-bold hover:bg-white/10"><RotateCcw className="h-4 w-4" aria-hidden="true" /> Watch again</button>
        </div>
      </motion.div>
    </motion.div>
  </BookStage>
);

/** Full-screen trailer. Space pauses, Esc closes. With reduced motion it goes straight to the end card. */
/** ownMusic: stop the score when the trailer closes (false when the home intro owns the music). */
/** intro: the trailer opens by itself ahead of the reader, so Skip goes straight to the book. */
export const BookTrailer = ({ onClose, zIndex = 100, ownMusic = true, intro = false }: { onClose: () => void; zIndex?: number; ownMusic?: boolean; intro?: boolean }) => {
  const reduce = useReducedMotion();
  const last = SHOTS.length - 1;
  const [i, setI] = useState(reduce ? last : 0);
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const shot = SHOTS[i];

  // The score starts with the trailer (it was opened by a click, so the browser allows sound).
  // As an intro nobody has clicked yet, so it waits for a tap that is not on a button.
  useEffect(() => {
    const score = getScore();
    const tap = (e: Event) => {
      if (!(e.target as Element).closest("button, a") && !score.muted) score.start();
    };
    if (intro) window.addEventListener("pointerdown", tap);
    else score.start();
    return () => {
      window.removeEventListener("pointerdown", tap);
      if (ownMusic) score.stop();
    };
  }, [ownMusic, intro]);

  // Lights clunk on with each shot, a swell runs up to the title, and the title lands on a hit.
  useEffect(() => {
    const k = SHOTS[i].kind;
    if (k === "sketch" || k === "hero") getScore().hit();
    if (k === "title") getScore().hit(1.3);
  }, [i, run]);
  useEffect(() => {
    if (SHOTS[i].kind !== "quote" || paused) return;
    const t = setTimeout(() => getScore().rise(2.6), Math.max(0, SHOTS[i].ms - 2600));
    return () => clearTimeout(t);
  }, [i, run, paused]);

  // Load every picture up front so no shot opens on a half-drawn image.
  useEffect(() => { BOOK_IMAGES.forEach((s) => { new Image().src = s; }); }, []);

  useEffect(() => {
    if (paused || i === last) return;
    const t = setTimeout(() => setI((n) => Math.min(n + 1, last)), shot.ms);
    return () => clearTimeout(t);
  }, [i, paused, last, shot.ms, run]);

  const replay = useCallback(() => { setI(0); setPaused(false); setRun((r) => r + 1); }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); }
      if (e.key === " ") { e.preventDefault(); e.stopImmediatePropagation(); setPaused((p) => !p); }
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("keydown", key, true); document.body.style.overflow = overflow; };
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Trailer: Gentle Architect, The Lonely Build" style={{ zIndex }} className="fixed inset-0 overflow-hidden bg-black">
      <AnimatePresence mode="wait">
        <motion.div key={`${run}-${shot.key}`} className="absolute inset-0" exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
          {shot.kind === "sketch" && <SketchShot src={shot.src} grade={shot.grade} pan={shot.pan} ms={shot.ms} />}
          {shot.kind === "quote" && <QuoteShot />}
          {shot.kind === "title" && <TitleShot />}
          {shot.kind === "hero" && (
            <BookStage>
              <BookOnStage ms={shot.ms} />
            </BookStage>
          )}
          {shot.kind === "end" && <EndCard onReplay={replay} onClose={onClose} intro={intro} />}
          <Caption text={shot.caption} />
        </motion.div>
      </AnimatePresence>

      {/* letterbox bars close in at the start */}
      {(["top-0", "bottom-0"] as const).map((pos) => (
        <motion.div key={`${run}-${pos}`} aria-hidden="true" className={`pointer-events-none absolute inset-x-0 ${pos} z-30 bg-black`} initial={{ height: reduce ? "8vh" : "50vh" }} animate={{ height: "8vh" }} transition={{ duration: 1.6, ease }} />
      ))}

      {intro && i !== last && (
        <button type="button" autoFocus onClick={onClose} className="absolute bottom-[10vh] right-4 z-40 whitespace-nowrap rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black shadow-lg hover:bg-amber-100">
          Skip intro →
        </button>
      )}

      <div className="absolute right-3 top-3 z-40 flex gap-2">
        <SoundButton />
        {i !== last && (
          <>
            <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"} className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20">
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
            {!intro && <button type="button" onClick={() => setI(last)} className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest text-white hover:bg-white/20">Skip</button>}
          </>
        )}
        <button type="button" onClick={onClose} aria-label="Close the trailer" className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X className="h-4 w-4" /></button>
      </div>
    </div>,
    document.body,
  );
};
