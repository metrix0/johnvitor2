import { resume } from "./src/resume.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
const data = JSON.parse(
  await readFile(new URL("./src/content.json", import.meta.url), "utf8"),
);
for (const locale of ["en", "pt"]) {
  const profile = data.cv[locale];
  const bytes = await resume(profile, locale === "en");
  const count = (await PDFDocument.load(bytes)).getPageCount();
  console.log(locale, count, "pages");
  if (count > 2) throw Error("Check PDF overflow");
  await writeFile(
    new URL(locale === "en" ? "../cven.pdf" : "../cvbr.pdf", import.meta.url),
    bytes,
  );
}
