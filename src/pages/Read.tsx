import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { usePageTitle } from "@/components/studio/parts";
import { book } from "@/data/book";
import { BookTrailer } from "@/components/studio/BookTrailer";

/** Flip book of Gentle Architect. Everything up to halfway through chapter 1 is free to read; the pages in /public/read are otherwise encrypted with a password. */

const TOTAL = 89;
// The same product page /buy opens. A script redirect stays in the browser, so iPhones can complete the purchase.
const AMAZON = "https://www.amazon.com/dp/B0HV9P6Z8Y";
const RATIO = 2 / 3; // 6 x 9 inch print page
const STORE = "gentle-architect-page";
const SESSION = "gentle-architect-key";
const INTRO = "gentle-architect-intro"; // the trailer plays once per visit
// Cover, then preface to halfway through chapter 1; keep in step with scripts/book/encrypt-pages.mjs.
const PREVIEW = [1, ...Array.from({ length: 15 }, (_, i) => i + 7)];
const ALL = Array.from({ length: TOTAL }, (_, i) => i + 1);
const PREVIEW_URLS: Record<number, string> = Object.fromEntries(
  PREVIEW.map((n) => [n, `/read/preview-${String(n).padStart(3, "0")}.webp`]),
);

const CONTENTS: [string, number][] = [
  ["Cover", 1], ["Contents", 5], ["Preface", 7], ["0 · The Gentle Architect", 11], ["1 · The Soil of Your Life", 19],
  ["2 · Reading the Old Blueprints", 24], ["3 · The Myth of the Finished Building", 29], ["4 · The First Brick", 34],
  ["5 · Pouring the Footings", 38], ["6 · Water, Not Acid", 47], ["7 · The Scaffolding", 53], ["8 · Windows and Doors", 56],
  ["9 · The Load-Bearing Wall", 60], ["10 · When the Wind Knocks a Wall Down", 66], ["11 · The Quiet Room", 74],
  ["12 · The Library", 78], ["13 · The Hearth", 82], ["Conclusion", 87], ["About the Author", 89],
];

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const pageFile = (n: number) => `/read/page-${String(n).padStart(3, "0")}.bin`;

const importKey = (raw: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
const open = (key: CryptoKey, data: ArrayBuffer) =>
  crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12));

const download = async (path: string) => {
  const res = await fetch(path, { cache: "no-cache" });
  if (!res.ok) throw new Error(String(res.status));
  return res;
};

/** Turns the password into the book's key. Returns null when the password is wrong. */
async function unlock(password: string) {
  const { salt, iterations } = await (await download("/read/lock.json")).json();
  const first = await (await download(pageFile(1))).arrayBuffer();
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const raw = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromBase64(salt), iterations }, base, 256),
  );
  const key = await importKey(raw);
  try {
    await open(key, first);
  } catch {
    return null;
  }
  sessionStorage.setItem(SESSION, toBase64(raw));
  return key;
}

/** Fetches and unlocks the pages asked for, keeping them as object URLs. */
function usePages(key: CryptoKey | null, wanted: number[], onStale: () => void) {
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const loading = useRef(new Set<number>());

  useEffect(() => {
    if (!key) return;
    wanted.forEach(async (n) => {
      if (loading.current.has(n)) return;
      loading.current.add(n);
      let data: ArrayBuffer;
      try {
        data = await (await download(pageFile(n))).arrayBuffer();
      } catch {
        loading.current.delete(n);
        setError(true);
        return;
      }
      try {
        const url = URL.createObjectURL(new Blob([await open(key, data)], { type: "image/webp" }));
        setUrls((u) => ({ ...u, [n]: url }));
      } catch {
        loading.current.delete(n);
        onStale(); // the remembered key no longer fits the pages
      }
    });
  }, [key, wanted.join(), attempt]);

  const retry = () => {
    setError(false);
    setAttempt((a) => a + 1);
  };
  return { urls, error, retry };
}

/** Size of one page so that the whole book fits the space, never cropped. */
function useFit() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const spread = box.w >= 720 && box.w > box.h;
  const pageW = Math.floor(Math.max(0, Math.min(box.w / (spread ? 2 : 1), box.h * RATIO)));
  return { ref, spread, pageW, pageH: Math.floor(pageW / RATIO) };
}

const Face = ({ n, url, back }: { n?: number; url?: string; back?: boolean }) => (
  <div
    className="absolute inset-0 overflow-hidden bg-white"
    style={{ backfaceVisibility: "hidden", transform: back ? "rotateY(180deg)" : undefined }}
  >
    {n && url ? (
      <img src={url} alt={`Page ${n} of Gentle Architect`} draggable={false} className="h-full w-full object-contain" />
    ) : n ? (
      <span className="flex h-full items-center justify-center text-sm text-neutral-500">Loading page {n}…</span>
    ) : null}
  </div>
);

// Fixed positions, so the snow does not jump about when the page re-renders.
const FLAKES = Array.from({ length: 36 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  size: 3 + (i % 4) * 1.5,
  time: `${9 + (i % 7) * 1.7}s`,
  delay: `${-(i * 1.3)}s`,
}));

const Decor = () => (
  <div className="xmas-decor" aria-hidden="true">
    {FLAKES.map((f, i) => (
      <span
        key={i}
        className="xmas-flake"
        style={{ left: f.left, width: f.size, height: f.size, animationDuration: f.time, animationDelay: f.delay }}
      />
    ))}
    <div className="xmas-lights">
      {Array.from({ length: 18 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  </div>
);

const Read = () => {
  usePageTitle("Read Gentle Architect");
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [password, setPassword] = useState("");
  const [asking, setAsking] = useState(false);
  const [count, setCount] = useState<number | null>(null); // 3, 2, 1, then off to Amazon
  const [intro, setIntro] = useState(() => !sessionStorage.getItem(INTRO));
  const endIntro = useCallback(() => {
    sessionStorage.setItem(INTRO, "1");
    setIntro(false);
  }, []);
  const [status, setStatus] = useState<"" | "busy" | "wrong" | "failed">("");
  // "page" counts through the pages on offer: the preview when locked, the whole book when unlocked.
  const [page, setPage] = useState(1);
  const list = key ? ALL : PREVIEW;
  const total = list.length;
  const { ref, spread, pageW, pageH } = useFit();
  const shell = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);

  // A "leaf" is one sheet of paper. In a spread it carries two pages; on a narrow screen, one.
  const per = spread ? 2 : 1;
  const leaves = Math.ceil(total / per);
  const lastTurn = spread ? Math.floor(total / 2) : total - 1;
  const turned = spread ? Math.floor(page / 2) : page - 1;
  const visible = (spread ? [turned * 2, turned * 2 + 1].filter((i) => i >= 1 && i <= total) : [page]).map((i) => list[i - 1]);

  const go = useCallback(
    (t: number) => {
      const next = Math.min(lastTurn, Math.max(0, t));
      setPage(spread ? Math.max(1, next * 2) : next + 1);
    },
    [spread, lastTurn],
  );

  // Open where the reader left off, or just after the free sample.
  const enter = useCallback((k: CryptoKey) => {
    const saved = Number(localStorage.getItem(STORE));
    setPage(saved > PREVIEW[PREVIEW.length - 1] && saved <= TOTAL ? saved : 22);
    setKey(k);
    setStatus("");
    setPassword("");
  }, []);

  const lock = useCallback(() => {
    sessionStorage.removeItem(SESSION);
    setKey(null);
    setPage(1);
  }, []);

  useEffect(() => {
    const saved = sessionStorage.getItem(SESSION);
    if (saved) importKey(fromBase64(saved)).then(enter, lock);
  }, [enter, lock]);

  useEffect(() => {
    if (count === null) return;
    const timer = setTimeout(() => {
      // Cleared before leaving, so coming back does not show the countdown again.
      setCount(count > 1 ? count - 1 : null);
      if (count === 1) window.location.assign(AMAZON);
    }, 1000);
    return () => clearTimeout(timer);
  }, [count]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim() || status === "busy") return;
    setStatus("busy");
    try {
      const k = await unlock(password.trim());
      if (k) enter(k);
      else setStatus("wrong");
    } catch {
      setStatus("failed");
    }
  };

  const wanted = Array.from({ length: 9 }, (_, i) => page - 3 + i).filter((n) => n >= 1 && n <= TOTAL);
  const { urls: opened, error, retry } = usePages(key, wanted, lock);
  // The free pages are served as they are, so a correction to one does not need the book encrypting again.
  const urls = key ? { ...opened, ...PREVIEW_URLS } : PREVIEW_URLS;

  useEffect(() => {
    if (key) localStorage.setItem(STORE, String(page));
  }, [key, page]);

  useEffect(() => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/christmas.css";
    document.head.appendChild(css);
    return () => css.remove();
  }, []);

  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") go(turned + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(turned - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, turned]);

  const chapter = [...CONTENTS].reverse().find(([, p]) => p <= visible[visible.length - 1]) ?? CONTENTS[0];
  // Centre a closed book (cover or back cover) instead of leaving it off to one side.
  const shift = !spread ? 0 : turned === 0 ? -pageW / 2 : visible.length === 1 ? pageW / 2 : 0;
  const button = "xmas-round";

  return (
    <div ref={shell} className="xmas flex h-[100dvh] flex-col gap-1.5 overflow-hidden px-1 pb-1.5 pt-5 sm:px-2">
      <Decor />
      {intro && <BookTrailer intro zIndex={1000} onClose={endIntro} />}
      {count !== null && (
        <div role="alertdialog" aria-label="Opening Amazon" className="fixed inset-0 z-[500] flex flex-col items-center justify-center gap-4 bg-black/75 text-center text-white">
          <p className="text-lg">Opening Amazon in</p>
          <p key={count} className="xmas-count text-8xl font-bold" aria-live="assertive">
            {count}
          </p>
          <button type="button" autoFocus onClick={() => setCount(null)} className="rounded-full border border-white/70 px-5 py-2">
            Cancel
          </button>
        </div>
      )}
      <header className="flex items-center justify-between gap-3">
        <Link to="/book" className="xmas-title xmas-rise truncate text-sm sm:text-base">
          🎄 Gentle Architect <span className="xmas-soft hidden text-sm font-normal sm:inline">· Aaron Prince</span>
        </Link>
        <div className="flex items-center gap-2">
          <select
            aria-label="Jump to chapter"
            value={chapter[1]}
            onChange={(e) => {
              setPage(list.indexOf(Number(e.target.value)) + 1);
              e.target.blur();
            }}
            className="xmas-field max-w-[8.5rem] sm:max-w-[11rem] px-3 py-1 text-sm"
          >
            {CONTENTS.filter(([, p]) => list.includes(p)).map(([name, p]) => (
              <option key={p} value={p}>
                {name}
              </option>
            ))}
          </select>
          {document.fullscreenEnabled && (
            <button
              type="button"
              aria-label="Full screen"
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : shell.current?.requestFullscreen())}
              className={button}
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      <main
        ref={ref}
        className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = touch.current === null ? 0 : e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 40) go(turned + (dx < 0 ? 1 : -1));
          touch.current = null;
        }}
      >
          <div key={key ? "open" : "preview"} className="xmas-rise xmas-later">
          <div
            className="relative shrink-0"
            style={{
              width: pageW * per,
              height: pageH,
              perspective: "2400px",
              transform: `translateX(${shift}px)`,
              transition: "transform 0.6s ease",
            }}
          >
            {Array.from({ length: leaves }, (_, i) => i)
              .filter((i) => i >= turned - 2 && i <= turned + 1)
              .map((i) => {
                const flipped = i < turned;
                const front = list[spread ? i * 2 : i];
                const back = spread ? list[i * 2 + 1] : undefined;
                return (
                  <div
                    key={`${per}-${i}`}
                    className="absolute top-0 shadow-2xl motion-reduce:!transition-none"
                    style={{
                      left: spread ? pageW : 0,
                      width: pageW,
                      height: pageH,
                      transformOrigin: "left center",
                      transformStyle: "preserve-3d",
                      transform: `rotateY(${flipped ? -180 : 0}deg)`,
                      transition: "transform 0.7s cubic-bezier(0.4, 0.1, 0.2, 1)",
                      zIndex: flipped ? i : leaves - i,
                      // On a narrow screen a turned page has nowhere to lie, so it leaves the screen.
                      visibility: !spread && i < turned - 1 ? "hidden" : "visible",
                    }}
                  >
                    <Face n={front} url={urls[front ?? 0]} />
                    <Face n={back} url={urls[back ?? 0]} back />
                  </div>
                );
              })}
            <button
              type="button"
              aria-label="Previous page"
              onClick={() => go(turned - 1)}
              className="absolute inset-y-0 left-0 z-[200] w-1/3 cursor-w-resize"
            />
            <button
              type="button"
              aria-label="Next page"
              onClick={() => go(turned + 1)}
              className="absolute inset-y-0 right-0 z-[200] w-2/3 cursor-e-resize"
            />
          </div>
          </div>
        {error && (
          <button type="button" onClick={retry} className="xmas-btn absolute bottom-3 z-[300]">
            A page did not load. Try again
          </button>
        )}
        {book.kindle && (
          <button
            type="button"
            onClick={() => setCount(3)}
            className="xmas-btn xmas-buy absolute bottom-2 right-2 z-[250] whitespace-nowrap text-sm"
          >
            🛒 Buy on Kindle
          </button>
        )}
      </main>

      <footer className="xmas-rise xmas-last mx-auto flex w-full max-w-3xl flex-col gap-1.5">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Previous page" onClick={() => go(turned - 1)} disabled={turned === 0} className={button}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          <input
            type="range"
            aria-label="Page"
            min={1}
            max={total}
            value={page}
            onChange={(e) => setPage(Number(e.target.value))}
            className="min-w-0 flex-1 accent-[#8e2a26]"
          />
          <p className="xmas-soft min-w-[3.5rem] text-center text-sm tabular-nums" aria-live="polite">
            {visible[0] === 1 && visible.length === 1 ? "Cover" : `${visible.join("–")} / ${TOTAL}`}
          </p>
          <button type="button" aria-label="Next page" onClick={() => go(turned + 1)} disabled={turned === lastTurn} className={button}>
            <ChevronRight className="h-5 w-5" />
          </button>
          {!key && (
            <button type="button" aria-expanded={asking} onClick={() => setAsking((a) => !a)} aria-label="Open the full book" className="xmas-btn whitespace-nowrap !px-3 text-sm sm:!px-5">
              🎁<span className="hidden sm:inline"> Full book</span>
            </button>
          )}
        </div>
        {!key && (asking || page === total) && (
          <form onSubmit={submit} className="xmas-card mx-auto flex w-full max-w-md flex-col items-center gap-2 text-center">
            <p className="xmas-soft text-sm">Free to halfway through chapter 1. Enter the password to open the rest.</p>
            <div className={`flex w-full max-w-sm gap-2 ${status === "wrong" ? "xmas-shake" : ""}`}>
              <input
                type="password"
                aria-label="Password"
                placeholder="Password"
                autoCapitalize="none"
                autoCorrect="off"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setStatus("");
                }}
                className="xmas-field min-w-0 flex-1 px-4 py-2 text-base"
              />
              <button type="submit" disabled={status === "busy"} className="xmas-btn">
                {status === "busy" ? "Unlocking…" : "Unlock"}
              </button>
            </div>
            <p className="text-sm" role="status">
              {status === "wrong" && <span className="font-semibold text-[#8e2a26]">That password is not right. </span>}
              {status === "failed" && <span className="font-semibold text-[#8e2a26]">Could not reach the book. Try again. </span>}
              {book.kindle && (
                <a href="/buy" className="xmas-link">
                  Get it on Kindle
                </a>
              )}
            </p>
          </form>
        )}
      </footer>
    </div>
  );
};

export default Read;
