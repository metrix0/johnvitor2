import * as icons from "simple-icons";
import { readFile, writeFile } from "node:fs/promises";
const names = [
  "siTypescript",
  "siReact",
  "siNextdotjs",
  "siNodedotjs",
  "siPostgresql",
  "siGithub",
];
const source = names.map((n) => {
  const { title, path } = icons[n];
  return "export const " + n + "=" + JSON.stringify({ title, path }) + ";";
});
// Lobe Icons (MIT). License in career/lobe-icons-license.txt.
for (const file of ["openai", "codex", "claudecode"]) {
  const svg = await readFile(
    new URL(
      "./node_modules/@lobehub/icons-static-svg/icons/" + file + ".svg",
      import.meta.url,
    ),
    "utf8",
  );
  const paths = [...svg.matchAll(/<path [^>]*?\bd="([^"]+)"/g)];
  if (paths.length !== 1 || !svg.includes('viewBox="0 0 24 24"'))
    throw Error("Unexpected icon: " + file);
  source.push("export const " + file + "=" + JSON.stringify(paths[0][1]) + ";");
}
await writeFile(
  new URL("./src/logos.mjs", import.meta.url),
  "// Generated from simple-icons and Lobe Icons (MIT) by logos.mjs\n" +
    source.join("\n") +
    "\n",
);
