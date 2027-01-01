import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { format } from "prettier";

// Netlify serves the existing repo root, including other independent apps.
for (const name of ["index.html", "en.html"]) {
  const html = await readFile("dist/" + name, "utf8");
  if (html.includes("/_astro/"))
    throw new Error(
      "Unexpected bundled asset. Review the static publish step.",
    );
  await writeFile(
    "../" + name,
    await format(html, {
      parser: "html",
      printWidth: 112,
      htmlWhitespaceSensitivity: "css",
    }),
  );
}
const fonts = "../career/fonts/";
await mkdir(fonts, { recursive: true });
for (const [pkg, file] of [
  ["@fontsource-variable/syne", "syne-latin-wght-normal.woff2"],
  ["@fontsource/poppins", "poppins-latin-400-normal.woff2"],
  ["@fontsource/poppins", "poppins-latin-600-normal.woff2"],
]) {
  await copyFile("node_modules/" + pkg + "/files/" + file, fonts + file);
  const license = await readFile("node_modules/" + pkg + "/LICENSE", "utf8");
  await writeFile(
    fonts + file.split("-")[0] + "-license.txt",
    license.replace(/[ \t]+$/gm, ""),
  );
}
