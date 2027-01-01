import { siGithub } from "simple-icons";
import { writeFile } from "node:fs/promises";

// Ship only the GitHub icon to the server renderer.
await writeFile(
  new URL("./src/logos.mjs", import.meta.url),
  "// Generated from simple-icons by logos.mjs\nexport const siGithub=" +
    JSON.stringify({ title: siGithub.title, path: siGithub.path }) +
    ";\n",
);
