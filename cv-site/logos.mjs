import * as icons from "simple-icons";
import { writeFile } from "node:fs/promises";
const names = [
  "siTypescript",
  "siReact",
  "siNextdotjs",
  "siNodedotjs",
  "siPostgresql",
  "siSupabase",
  "siGithub",
];
const source = names.map((n) => {
  const { title, path } = icons[n];
  return "export const " + n + "=" + JSON.stringify({ title, path }) + ";";
});
await writeFile(
  new URL("./src/logos.mjs", import.meta.url),
  "// Generated from simple-icons by logos.mjs\n" + source.join("\n") + "\n",
);
