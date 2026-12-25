import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { usePageTitle } from "@/components/studio/parts";
import { book } from "@/data/book";

/** Private flip book of Gentle Architect. The pages in /public/read are encrypted; the key travels after # in the link. */

const TOTAL = 89;
const RATIO = 2 / 3; // 6 x 9 inch print page
const STORE = "gentle-architect-page";

const CONTENTS: [string, number][] = [
  ["Cover", 1], ["Contents", 5], ["Preface", 7], ["0 · The Gentle Architect", 11], ["1 · The Soil of Your Life", 19],
  ["2 · Reading the Old Blueprints", 24], ["3 · The Myth of the Finished Building", 29], ["4 · The First Brick", 34],
  ["5 · Pouring the Footings", 38], ["6 · Water, Not Acid", 47], ["7 · The Scaffolding", 53], ["8 · Windows and Doors", 56],
  ["9 · The Load-Bearing Wall", 60], ["10 · When the Wind Knocks a Wall Down", 66], ["11 · The Quiet Room", 74],
  ["12 · The Library", 78], ["13 · The Hearth", 82], ["Conclusion", 87], ["About the Author", 89],
];

const fromBase64Url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Fetches and unlocks the pages asked for, keeping them as object URLs. */
function usePages(secret: string, wanted: number[]) {
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [error, setError] = useState<"" | "link" | "network">("");
  const [attempt, setAttempt] = useState(0);
  const loading = useRef(new Set<number>());

  useEffect(() => {
    if (!secret) return;
    wanted.forEach(async (n) => {
      if (loading.current.has(n)) return;
      loading.current.add(n);
      let data: ArrayBuffer;
      try {
        const res = await fetch(`/read/page-${String(n).padStart(3, "0")}.bin`);
        if (!res.ok) throw new Error(String(res.status));
        data = await res.arrayBuffer();
      } catch {
        loading.current.delete(n);
        setError("network");
        return;
      }
      try {
        const key = await crypto.subtle.importKey("raw", fromBase64Url(secret), "AES-GCM", false, ["decrypt"]);
        const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12));
        const url = URL.createObjectURL(new Blob([plain], { type: "image/webp" }));
        setUrls((u) => ({ ...u, [n]: url }));
      } catch {
        setError("link");
      }
    });
  }, [secret, wanted.join(), attempt]);

  const retry = () => {
    setError("");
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

const Face = ({ n, url, back }: { n: number; url?: string; back?: boolean }) => (
  <div
    className="absolute inset-0 overflow-hidden bg-white"
    style={{ backfaceVisibility: "hidden", transform: back ? "rotateY(180deg)" : undefined }}
  >
    {n >= 1 && n <= TOTAL && url ? (
      <img src={url} alt={`Page ${n} of Gentle Architect`} draggable={false} className="h-full w-full object-contain" />
    ) : n >= 1 && n <= TOTAL ? (
      <span className="flex h-full items-center justify-center text-sm text-neutral-400">Loading page {n}…</span>
    ) : null}
  </div>
);

const Read = () => {
  usePageTitle("Read Gentle Architect");
  const secret = useLocation().hash.slice(1);
  const [page, setPage] = useState(() => {
    const saved = Number(localStorage.getItem(STORE));
    return saved >= 1 && saved <= TOTAL ? saved : 1;
  });
  const { ref, spread, pageW, pageH } = useFit();
  const shell = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);

  // A "leaf" is one sheet of paper. In a spread it carries two pages; on a narrow screen, one.
  const per = spread ? 2 : 1;
  const leaves = Math.ceil(TOTAL / per);
  const lastTurn = spread ? Math.floor(TOTAL / 2) : TOTAL - 1;
  const turned = spread ? Math.floor(page / 2) : page - 1;
  const visible = spread ? [turned * 2, turned * 2 + 1].filter((n) => n >= 1 && n <= TOTAL) : [page];

  const go = useCallback(
    (t: number) => {
      const next = Math.min(lastTurn, Math.max(0, t));
      setPage(spread ? Math.max(1, next * 2) : next + 1);
    },
    [spread, lastTurn],
  );

  const wanted = Array.from({ length: 9 }, (_, i) => page - 3 + i).filter((n) => n >= 1 && n <= TOTAL);
  const { urls, error, retry } = usePages(secret, wanted);

  useEffect(() => localStorage.setItem(STORE, String(page)), [page]);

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

  const locked = !secret || error === "link";
  const chapter = [...CONTENTS].reverse().find(([, p]) => p <= visible[visible.length - 1])!;
  // Centre a closed book (cover or back cover) instead of leaving it off to one side.
  const shift = !spread ? 0 : turned === 0 ? -pageW / 2 : visible.length === 1 ? pageW / 2 : 0;
  const button = "rounded-full border border-line p-2 text-violet-light transition hover:border-violet-light disabled:opacity-40";

  return (
    <div ref={shell} className="flex h-[100dvh] flex-col gap-3 overflow-hidden bg-neutral-950 px-3 py-3 text-neutral-100">
      <header className="flex items-center justify-between gap-3">
        <Link to="/book" className="truncate text-sm font-semibold">
          Gentle Architect <span className="font-normal text-soft">· Aaron Prince</span>
        </Link>
        {!locked && (
          <div className="flex items-center gap-2">
            <select
              aria-label="Jump to chapter"
              value={chapter[1]}
              onChange={(e) => {
                setPage(Number(e.target.value));
                e.target.blur();
              }}
              className="max-w-[11rem] rounded-full border border-line bg-neutral-900 px-3 py-1.5 text-sm"
            >
              {CONTENTS.map(([name, p]) => (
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
        )}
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
        {locked ? (
          <div className="max-w-sm text-center">
            <h1 className="text-2xl font-bold">This copy is by invitation</h1>
            <p className="mt-3 text-soft">
              {secret ? "That reading link is not complete." : "You need the full reading link from Aaron to open the book."}
            </p>
            {book.kindle && (
              <a href={book.kindle} target="_blank" rel="noreferrer" className="btn-primary mt-6 inline-flex">
                Get it on Kindle
              </a>
            )}
          </div>
        ) : (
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
                const front = spread ? i * 2 + 1 : i + 1;
                const back = spread ? i * 2 + 2 : 0;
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
                    <Face n={front} url={urls[front]} />
                    <Face n={back} url={urls[back]} back />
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
        )}
        {error === "network" && (
          <button type="button" onClick={retry} className="btn-primary absolute bottom-3 z-[300]">
            A page did not load. Try again
          </button>
        )}
      </main>

      {!locked && (
        <footer className="mx-auto flex w-full max-w-2xl items-center gap-3">
          <button type="button" aria-label="Previous page" onClick={() => go(turned - 1)} disabled={turned === 0} className={button}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          <input
            type="range"
            aria-label="Page"
            min={1}
            max={TOTAL}
            value={page}
            onChange={(e) => setPage(Number(e.target.value))}
            className="min-w-0 flex-1 accent-violet-500"
          />
          <p className="w-20 text-center text-sm tabular-nums text-soft" aria-live="polite">
            {visible.join("–")} / {TOTAL}
          </p>
          <button type="button" aria-label="Next page" onClick={() => go(turned + 1)} disabled={turned === lastTurn} className={button}>
            <ChevronRight className="h-5 w-5" />
          </button>
        </footer>
      )}
    </div>
  );
};

export default Read;
