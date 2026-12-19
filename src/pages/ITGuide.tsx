import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Note, Reveal, usePageTitle } from "@/components/studio/parts";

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
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {parts.map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-line bg-panel p-5">
              <dt className="font-semibold">{t}</dt>
              <dd className="mt-1 text-sm text-soft">{d}</dd>
            </div>
          ))}
        </dl>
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
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {laptops.map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-line bg-panel p-5">
              <dt className="font-semibold">{t}</dt>
              <dd className="mt-1 text-sm text-soft">{d}</dd>
            </div>
          ))}
        </dl>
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
    </div>
  );
};

export default ITGuide;
