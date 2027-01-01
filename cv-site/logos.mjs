import {
  siTypescript,
  siReact,
  siNextdotjs,
  siNodedotjs,
  siPostgresql,
  siGithub,
} from "simple-icons";
import { readFile, writeFile } from "node:fs/promises";

// Lobe Icons (MIT). License in career/lobe-icons-license.txt.
const svg = await readFile(
  new URL(
    "./node_modules/@lobehub/icons-static-svg/icons/openai.svg",
    import.meta.url,
  ),
  "utf8",
);
const paths = [...svg.matchAll(/<path [^>]*?\bd="([^"]+)"/g)];
if (paths.length !== 1 || !svg.includes('viewBox="0 0 24 24"'))
  throw Error("Unexpected OpenAI icon");
const stack = [
  siTypescript,
  siReact,
  siNextdotjs,
  siNodedotjs,
  siPostgresql,
  { title: "OpenAI API", path: paths[0][1] },
].map(({ title, path }) => ({ title, path }));
await writeFile(
  new URL("./src/logos.mjs", import.meta.url),
  "// Generated from simple-icons and Lobe Icons (MIT) by logos.mjs\n" +
    "export const siGithub=" +
    JSON.stringify({ title: siGithub.title, path: siGithub.path }) +
    ";\n" +
    "export const stackIcons=" +
    JSON.stringify(stack) +
    ";\n",
);
