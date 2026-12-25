// Turns page images (page-001.webp …) into the encrypted files the /read flip book loads.
// Usage: node scripts/book/encrypt-pages.mjs <folder with the .webp pages> [existing key]
// The key is printed once and is never stored in the repository: it is the part after # in the reading link.
import { randomBytes, webcrypto } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [, , from, given] = process.argv;
if (!from) throw new Error("Give the folder that holds the page images.");

const raw = given ? Buffer.from(given, "base64url") : randomBytes(16);
const key = await webcrypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
const out = new URL("../../public/read/", import.meta.url);
await mkdir(out, { recursive: true });

const files = (await readdir(from)).filter((f) => /^page-\d{3}\.webp$/.test(f)).sort();
for (const file of files) {
  const iv = randomBytes(12);
  const sealed = await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await readFile(join(from, file)));
  await writeFile(new URL(file.replace(".webp", ".bin"), out), Buffer.concat([iv, Buffer.from(sealed)]));
}
console.log(`${files.length} pages encrypted\nkey: ${raw.toString("base64url")}`);
