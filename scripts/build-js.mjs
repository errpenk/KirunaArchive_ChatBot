import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { loadArchiveChunks } from "../server/archive.js";

const sourceRoot = new URL("../src/js/", import.meta.url);
const output = new URL("../public/js/generated/", import.meta.url);
await mkdir(output, { recursive: true });

for (const name of ["archive", "chat", "discourse", "timeline", "outside-map", "gallery"]) {
  const source = new URL(`${name}/`, sourceRoot);
  const parts = (await readdir(source)).filter(file => /^\d\d-.*\.js$/.test(file)).sort();
  if (!parts.length) throw new Error(`No source parts for ${name}`);
  const code = (await Promise.all(parts.map(file => readFile(new URL(file, source), "utf8")))).join("");
  await writeFile(new URL(`${name}.js`, output), code);
}

const entries = (await loadArchiveChunks()).map(({headingTokens, bodyTokens, ...entry}) => entry);
await writeFile(new URL("archive-index.js", output), `window.KirunaArchiveIndex=${JSON.stringify(entries)};\n`);
console.log(`Built offline archive index: ${entries.length} excerpts.`);
