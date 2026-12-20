import type { ReactElement } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Note, Reveal, usePageTitle } from "@/components/studio/parts";
import motherboard from "@/assets/guide/motherboard.jpg";
import cpu from "@/assets/guide/cpu.jpg";
import cooling from "@/assets/guide/cooling.jpg";
import ram from "@/assets/guide/ram.jpg";
import storage from "@/assets/guide/storage.jpg";
import psu from "@/assets/guide/psu.jpg";
import laptop from "@/assets/guide/laptop.jpg";
import netbook from "@/assets/guide/netbook.jpg";
import chromebook from "@/assets/guide/chromebook.jpg";

const photos: Record<string, string> = { Motherboard: motherboard, "Processor (CPU)": cpu, Cooling: cooling, "Memory (RAM)": ram, Storage: storage, "Power supply": psu, Laptop: laptop, Netbook: netbook, Chromebook: chromebook };

/** A real photo with the words on a frosted-glass panel over it. Parts without a photo keep their drawing on the same glass. */
const GlassCard = ({ title, text }: { title: string; text: string }) => {
  const src = photos[title];
  return (
    <div className="group relative flex min-h-[19rem] flex-col justify-end overflow-hidden rounded-3xl border border-white/15 bg-panel">
      {src ? (
        <img src={src} alt={title + " hardware"} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
      ) : (
        <div className="absolute inset-0 grid place-items-start bg-gradient-to-br from-violet/30 via-transparent to-sky-400/20 p-8 pt-10">
          <Art kind={title} />
        </div>
      )}
      <div className="relative m-3 rounded-2xl border border-white/25 bg-black/35 p-4 text-white shadow-lg shadow-black/30 backdrop-blur-xl backdrop-saturate-150">
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-white/85">{text}</p>
      </div>
    </div>
  );
};


/** Simple original line illustrations of each part, drawn as SVG so they stay sharp and match the site colours. */
const Art = ({ kind }: { kind: string }) => {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const fill = "currentColor";
  const shapes: Record<string, ReactElement> = {
    Motherboard: (
      <g {...stroke}>
        <rect x="14" y="6" width="92" height="68" rx="4" />
        <rect x="26" y="16" width="26" height="26" rx="2" />
        <rect x="31" y="21" width="16" height="16" rx="1" fill={fill} fillOpacity=".25" />
        <path d="M66 14v30M72 14v30M78 14v30M84 14v30" />
        <path d="M24 56h58" strokeWidth="5" />
        <rect x="92" y="14" width="8" height="14" rx="1" />
        <rect x="92" y="34" width="8" height="10" rx="1" />
        <circle cx="96" cy="62" r="3" />
        <path d="M24 66h30" />
      </g>
    ),
    "Processor (CPU)": (
      <g {...stroke}>
        <rect x="32" y="12" width="56" height="56" rx="5" />
        <rect x="44" y="24" width="32" height="32" rx="3" fill={fill} fillOpacity=".25" />
        <path d="M40 4v8M52 4v8M64 4v8M76 4v8M84 4v8M40 68v8M52 68v8M64 68v8M76 68v8M84 68v8M24 22h8M24 34h8M24 46h8M24 58h8M88 22h8M88 34h8M88 46h8M88 58h8" />
        <path d="M54 40h12M60 34v12" />
      </g>
    ),
    Cooling: (
      <g {...stroke}>
        <circle cx="44" cy="40" r="28" />
        <circle cx="44" cy="40" r="5" fill={fill} fillOpacity=".4" />
        <path d="M44 35C44 20 56 16 60 22C56 28 50 32 44 35ZM49 40C64 40 68 52 62 56C56 52 52 46 49 40ZM44 45C44 60 32 64 28 58C32 52 38 48 44 45ZM39 40C24 40 20 28 26 24C32 28 36 34 39 40Z" />
        <path d="M80 14v52M88 14v52M96 14v52M104 14v52M78 14h28M78 66h28" />
      </g>
    ),
    "Memory (RAM)": (
      <g {...stroke}>
        <rect x="8" y="18" width="104" height="38" rx="3" />
        <rect x="16" y="26" width="16" height="16" rx="2" fill={fill} fillOpacity=".25" />
        <rect x="38" y="26" width="16" height="16" rx="2" fill={fill} fillOpacity=".25" />
        <rect x="66" y="26" width="16" height="16" rx="2" fill={fill} fillOpacity=".25" />
        <rect x="88" y="26" width="16" height="16" rx="2" fill={fill} fillOpacity=".25" />
        <path d="M8 62h38M58 62h54M46 56v10h12V56" />
        <path d="M14 66v4M22 66v4M30 66v4M38 66v4M66 66v4M74 66v4M82 66v4M90 66v4M98 66v4M106 66v4" />
      </g>
    ),
    Storage: (
      <g {...stroke}>
        <rect x="6" y="10" width="62" height="60" rx="5" />
        <circle cx="37" cy="40" r="20" />
        <circle cx="37" cy="40" r="4" fill={fill} fillOpacity=".4" />
        <path d="M37 40l16-12" />
        <rect x="78" y="22" width="36" height="36" rx="4" />
        <rect x="84" y="30" width="12" height="10" rx="1" fill={fill} fillOpacity=".25" />
        <path d="M84 48h24M84 52h16" />
      </g>
    ),
    "Power supply": (
      <g {...stroke}>
        <rect x="14" y="14" width="64" height="52" rx="5" />
        <circle cx="46" cy="40" r="17" />
        <path d="M46 28v24M34 40h24M38 32l16 16M54 32L38 48" />
        <path d="M78 28c14 0 14 0 24 0M78 40c14 0 14 0 28 0M78 52c14 0 14 0 24 0" />
        <rect x="100" y="24" width="8" height="8" rx="1" />
        <rect x="104" y="36" width="8" height="8" rx="1" />
        <rect x="100" y="48" width="8" height="8" rx="1" />
        <path d="M30 20h8" />
      </g>
    ),
    Laptop: (
      <g {...stroke}>
        <rect x="26" y="10" width="68" height="44" rx="4" />
        <rect x="32" y="16" width="56" height="32" rx="1" fill={fill} fillOpacity=".15" />
        <path d="M10 60h100l-6 8H16z" />
        <path d="M50 64h20" />
      </g>
    ),
    Netbook: (
      <g {...stroke}>
        <rect x="38" y="20" width="44" height="30" rx="3" />
        <rect x="42" y="24" width="36" height="22" rx="1" fill={fill} fillOpacity=".15" />
        <path d="M28 56h64l-4 7H32z" />
      </g>
    ),
    "Mini laptop": (
      <g {...stroke}>
        <rect x="30" y="14" width="60" height="38" rx="3" />
        <rect x="35" y="19" width="50" height="28" rx="1" fill={fill} fillOpacity=".15" />
        <path d="M18 58h84" strokeWidth="3" />
        <path d="M18 58l4 5h76l4-5" />
      </g>
    ),
    Chromebook: (
      <g {...stroke}>
        <rect x="26" y="10" width="68" height="44" rx="4" />
        <circle cx="60" cy="32" r="12" />
        <circle cx="60" cy="32" r="5" fill={fill} fillOpacity=".3" />
        <path d="M60 20v7M50 38l6-3.5M70 38l-6-3.5" />
        <path d="M10 60h100l-6 8H16z" />
      </g>
    ),
  };
  return (
    <svg viewBox="0 0 120 80" role="img" aria-label={kind + " illustration"} className="h-20 w-full text-violet-light">
      {shapes[kind]}
    </svg>
  );
};

const parts: [string, string][] = [
  ["Motherboard", "Everything plugs into it, so its sockets decide what the machine can use: the CPU socket, memory type, storage connectors and expansion slots."],
  ["Processor (CPU)", "Does the thinking. More cores help with many jobs at once; clock speed helps with one heavy job."],
  ["Cooling", "Heat is the quiet killer. A dusty fan or dried-out thermal paste makes a fast processor slow itself down to survive."],
  ["Memory (RAM)", "Short-term workspace. Too little and the computer leans on the disk, which is when it starts to crawl."],
  ["Storage", "Where everything lives. A solid-state drive makes an old machine feel new; a hard drive holds more for less money."],
  ["Power supply", "The part people forget until strange faults begin. Random restarts and no-boots are often a tired power supply, not a broken board."],
];

const steps: [string, string][] = [
  ["Identify the problem", "Ask what changed, what the person was doing, and whether it happens every time. Back up data before touching anything risky."],
  ["Make a theory", "Start with the simple, likely causes: loose cable, wrong setting, full disk, bad update."],
  ["Test the theory", "Change one thing at a time. If it confirms, move on; if not, make a new theory instead of forcing the first one."],
  ["Plan the fix", "Decide how to fix it, what it could affect, and who needs to know. If it is beyond your scope, escalate with your findings."],
  ["Apply the fix", "Do the plan, not a pile of random tweaks."],
  ["Verify", "Check the whole system works and the person agrees it is fixed, then add something that stops it happening again."],
  ["Document", "Write what was wrong, what you did and what worked. The next person, or you in six months, will need it."],
];

const laptops: [string, string][] = [
  ["Laptop", "A full-size portable with a complete operating system and enough power for real work."],
  ["Netbook", "Small, cheap and low-powered. Mostly retired now, but you still find them in old stock."],
  ["Mini laptop", "A compact, thin machine that trades ports and battery space for being easy to carry."],
  ["Chromebook", "Runs ChromeOS and leans on the web and cloud storage. Fast to start and simple to manage, but limited for desktop-only software."],
];

const studying = ["CompTIA A+ (Core 1 exam preparation complete)", "CompTIA Network+", "Udemy courses for CompTIA A+ and Network+", "Cisco CCNA (in progress)"];

const ITGuide = () => {
  usePageTitle("IT learning guide");
  return (
    <div className="mx-auto max-w-3xl px-5 pb-24 pt-32">
      <Reveal>
        <Link to="/writing" className="text-sm text-soft hover:text-fg">
          ← Writing
        </Link>
        <div className="mt-6">
          <Note>Learning in public</Note>
          <h1 className="h-section mt-1 md:text-6xl">The IT basics I keep coming back to.</h1>
          <p className="mt-4 text-lg text-soft">
            My day job puts me next to ATMs, printers and branch devices, and I am studying for more certifications. These are my own notes on the fundamentals, written so a newcomer can follow them.
          </p>
        </div>
      </Reveal>

      <Reveal className="mt-10">
        <div className="rounded-3xl border border-line bg-panel p-6">
          <h2 className="font-hand text-2xl text-violet-light">What I am studying now</h2>
          <p className="mt-2 text-sm text-soft">These are in progress. I list them as studying, not as earned.</p>
          <ul className="mt-3 space-y-2 text-soft">
            {studying.map((s) => (
              <li key={s} className="flex gap-3">
                <span className="text-cream">▹</span> {s}
              </li>
            ))}
          </ul>
        </div>
      </Reveal>

      <Reveal className="mt-6">
        <div className="rounded-3xl border border-line bg-panel p-6">
          <h2 className="font-hand text-2xl text-violet-light">Coming up</h2>
          <h3 className="mt-1 text-xl font-semibold">Intellibus AI Hackathon 2027</h3>
          <p className="mt-1 text-sm text-soft">January 23 to 24, 2027 · Montego Bay Convention Centre, Jamaica</p>
          <p className="mt-3 text-soft">
            Two days of building with AI, open to coders, non-coders and the tech curious, with prizes of US$15,000+ and jobs and networking opportunities. I plan to attend, and I will share what I build and learn here afterwards.
          </p>
          <a href="https://www.intellibushackathon.com" target="_blank" rel="noopener noreferrer" className="btn-ghost mt-4 inline-flex items-center gap-2">
            Event details <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      </Reveal>

      <Reveal className="mt-14">
        <h2 className="text-2xl font-bold">The six parts inside a PC</h2>
        <p className="mt-2 text-soft">Know these and most hardware conversations make sense.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {parts.map(([t, d]) => (
            <GlassCard key={t} title={t} text={d} />
          ))}
        </div>
      </Reveal>

      <Reveal className="mt-14">
        <h2 className="text-2xl font-bold">How I troubleshoot</h2>
        <p className="mt-2 text-soft">A method beats a hunch. This follows the same order CompTIA teaches for A+, and it is the habit I use at work.</p>
        <ol className="mt-5 space-y-3">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-4 rounded-2xl border border-line bg-panel p-5">
              <span className="font-mono text-sm text-soft">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1 text-sm text-soft">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Reveal>

      <Reveal className="mt-14">
        <h2 className="text-2xl font-bold">Formatting is not the answer</h2>
        <div className="mt-3 space-y-3 text-soft">
          <p>Reinstalling the operating system feels like progress, but it hides the cause. If you format without knowing why the machine failed, the fault often comes back and you have lost the evidence.</p>
          <p>
            Diagnose first: check storage health and free space, test memory, watch temperatures, look for a bad update or one misbehaving program. Format when you have found corruption you cannot repair, when malware cannot be removed with confidence, or when the machine is being handed to a new owner. Back up first, every time.
          </p>
        </div>
      </Reveal>

      <Reveal className="mt-14">
        <h2 className="text-2xl font-bold">Choosing a laptop</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {laptops.map(([t, d]) => (
            <GlassCard key={t} title={t} text={d} />
          ))}
        </div>
      </Reveal>

      <Reveal className="mt-14">
        <h2 className="text-2xl font-bold">UEFI, legacy BIOS and the EFI partition</h2>
        <div className="mt-3 space-y-3 text-soft">
          <p>The firmware on the motherboard starts the computer before the operating system loads. Older machines use legacy BIOS with a disk laid out as MBR. Newer ones use UEFI with a GPT disk, which handles drives over 2 TB and many more partitions.</p>
          <p>A UEFI machine keeps its boot files on a small EFI System Partition, usually formatted FAT32. If that partition is damaged or deleted, Windows will not start even though your files are fine. Many boards also offer a compatibility mode (CSM) that lets UEFI behave like legacy BIOS. Mixing the two modes is a common reason an installer cannot see a drive or a machine will not boot after cloning.</p>
        </div>
      </Reveal>

      <Reveal className="mt-14">
        <div className="rounded-3xl border border-line bg-panel p-6">
          <h2 className="font-hand text-2xl text-violet-light">Further reading</h2>
          <p className="mt-2 text-soft">
            Carlos Thomas runs a free IT learning thread that goes deeper on PC repair, laptops and UEFI. It is his work and well worth your time.
          </p>
          <a href="https://forums.carlosthomas.net/t/it-learning-discussion/20" target="_blank" rel="noopener noreferrer" className="btn-ghost mt-4 inline-flex items-center gap-2">
            Read his IT Learning Discussion <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      </Reveal>
      <p className="mt-10 text-xs text-soft">
        Photo credits, all from Wikimedia Commons: motherboard (Kurt Kaiser, CC0); CPU (ElooKoN, CC BY-SA 4.0); CPU cooler (Chi Ho Chan, CC BY 2.0); RAM (ElooKoN, CC BY-SA 4.0); hard drive (Zzubnik, public domain); power supply (Dmitry Makeev, CC BY-SA 4.0); laptop (Solutionservice21, CC BY-SA 4.0); netbook (Santeri Viinamäki, CC BY-SA 4.0); Chromebook (Syced, CC0).
      </p>
    </div>
  );
};

export default ITGuide;
