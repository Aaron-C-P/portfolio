// Turns page images (page-001.webp …) into the files the /read flip book loads.
// Usage: set BOOK_PASSWORD, then node scripts/book/encrypt-pages.mjs <folder with the .webp pages>
// The preview pages are copied as they are. Every page is also encrypted with a key derived from the
// password, which is never stored in the repository.
import { pbkdf2Sync, randomBytes, webcrypto } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// cover, preface and chapters up to halfway through chapter 1;
const PREVIEW = [1, ...Array.from({ length: 15 }, (_, i) => i + 7)]; // keep in step with src/pages/Read.tsx
const ITERATIONS = 600_000;

const from = process.argv[2];
const password = process.env.BOOK_PASSWORD;
if (!from || !password) throw new Error("Give the folder that holds the page images and set BOOK_PASSWORD.");

const salt = randomBytes(16);
const raw = pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");
const key = await webcrypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
const out = new URL("../../public/read/", import.meta.url);
await mkdir(out, { recursive: true });
await writeFile(new URL("lock.json", out), JSON.stringify({ salt: salt.toString("base64"), iterations: ITERATIONS }));

const files = (await readdir(from)).filter((f) => /^page-\d{3}\.webp$/.test(f)).sort();
for (const file of files) {
  const iv = randomBytes(12);
  const sealed = await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await readFile(join(from, file)));
  await writeFile(new URL(file.replace(".webp", ".bin"), out), Buffer.concat([iv, Buffer.from(sealed)]));
}
for (const n of PREVIEW) {
  const id = String(n).padStart(3, "0");
  await copyFile(join(from, `page-${id}.webp`), new URL(`preview-${id}.webp`, out));
}
console.log(`${files.length} pages encrypted, ${PREVIEW.length} preview pages copied`);
