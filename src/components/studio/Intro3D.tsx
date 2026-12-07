import { useEffect, type ReactNode } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";

/** Pointer position across the window as two springs in -0.5..0.5, so 3D objects lean toward the viewer's cursor. */
export const usePointer = () => {
  const reduce = useReducedMotion();
  const x = useSpring(useMotionValue(0), { stiffness: 70, damping: 16 });
  const y = useSpring(useMotionValue(0), { stiffness: 70, damping: 16 });
  useEffect(() => {
    if (reduce) return;
    const move = (e: PointerEvent) => {
      x.set(e.clientX / window.innerWidth - 0.5);
      y.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [reduce, x, y]);
  return { x, y };
};

/**
 * A real 3D book: front cover, spine, page block and back, built from CSS planes. It sways slowly on its own and leans
 * toward the pointer. `size` is the book's height; width and thickness follow from it.
 */
export const Book3D = ({ size, cover, title = "Gentle Architect" }: { size: string; cover: ReactNode; title?: string }) => {
  const reduce = useReducedMotion();
  const p = usePointer();
  const ry = useTransform(p.x, (v) => v * 36);
  const rx = useTransform(p.y, (v) => v * -14);
  const dims = { ["--h" as string]: size, ["--w" as string]: "calc(var(--h) * 0.6667)", ["--d" as string]: "calc(var(--h) * 0.085)" } as React.CSSProperties;
  const face = "absolute left-1/2 top-0";
  return (
    <div style={{ ...dims, height: "var(--h)", width: "var(--w)", perspective: "1400px" }} aria-hidden="true">
      <motion.div className="relative h-full w-full" style={{ transformStyle: "preserve-3d", rotateY: ry, rotateX: rx }}>
        <motion.div
          className="relative h-full w-full"
          style={{ transformStyle: "preserve-3d" }}
          initial={{ rotateY: -26 }}
          animate={reduce ? { rotateY: -26 } : { rotateY: [-38, -14, -38] }}
          transition={reduce ? undefined : { duration: 11, repeat: Infinity, ease: "easeInOut" }}
        >
          {/* front cover */}
          <div className="absolute inset-0" style={{ transform: "translateZ(calc(var(--d) / 2))" }}>{cover}</div>
          {/* back cover */}
          <div className="absolute inset-0 rounded-[3px] bg-[#1b1410]" style={{ transform: "rotateY(180deg) translateZ(calc(var(--d) / 2))" }} />
          {/* spine, on the left edge */}
          <div
            className={`${face} flex items-center justify-center overflow-hidden bg-gradient-to-r from-[#2a1d12] via-[#3a2918] to-[#2a1d12]`}
            style={{ height: "100%", width: "var(--d)", marginLeft: "calc(var(--d) / -2)", transform: "rotateY(-90deg) translateZ(calc(var(--w) / 2))" }}
          >
            <span className="whitespace-nowrap text-[0.7rem] font-semibold uppercase tracking-[0.3em] text-amber-200/85" style={{ writingMode: "vertical-rl", fontFamily: "'Playfair Display', Georgia, serif" }}>{title}</span>
          </div>
          {/* page block, on the right edge */}
          <div
            className={face}
            style={{
              height: "96%", top: "2%", width: "var(--d)", marginLeft: "calc(var(--d) / -2)",
              background: "repeating-linear-gradient(90deg, #f1e7d3 0 2px, #d9cdb3 2px 3px)",
              transform: "rotateY(90deg) translateZ(calc(var(--w) / 2))",
            }}
          />
          {/* top edge */}
          <div
            className={face}
            style={{ height: "var(--d)", width: "var(--w)", marginLeft: "calc(var(--w) / -2)", marginTop: "calc(var(--d) / -2)", background: "linear-gradient(180deg,#e8dcc2,#cdbf9f)", transform: "rotateX(90deg) translateZ(calc(var(--d) / 2))" }}
          />
        </motion.div>
      </motion.div>
    </div>
  );
};

/** A project screenshot floating in space: tilted away, hovering, leaning toward the pointer, with a second plane behind it for depth. */
export const FloatingShot = ({ src }: { src: string }) => {
  const reduce = useReducedMotion();
  const p = usePointer();
  const ry = useTransform(p.x, (v) => -22 + v * 24);
  const rx = useTransform(p.y, (v) => 6 + v * -14);
  const bx = useTransform(p.x, (v) => v * -26);
  return (
    <div className="pointer-events-none absolute right-[3%] top-1/2 hidden w-[28vw] max-w-[520px] -translate-y-1/2 lg:block" style={{ perspective: "1600px" }} aria-hidden="true">
      <motion.div style={{ transformStyle: "preserve-3d", rotateY: ry, rotateX: rx }}>
        <motion.div
          style={{ transformStyle: "preserve-3d" }}
          animate={reduce ? undefined : { y: [0, -14, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        >
          <motion.div className="absolute inset-0 rounded-xl bg-rose-200/15 ring-1 ring-white/10" style={{ transform: "translateZ(-90px) scale(1.06)", x: bx }} />
          <div className="overflow-hidden rounded-xl ring-1 ring-white/25 shadow-[0_50px_90px_rgba(0,0,0,0.65)]" style={{ transform: "translateZ(0)" }}>
            <img src={src} alt="" className="aspect-[4/3] w-full object-cover object-top" draggable={false} />
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
};
