import { readFile, writeFile, rename } from "node:fs/promises";
import { publicProfile } from "./knowledge.mjs";
import { stdin } from "node:process";

// Local, authenticated builds only. The owner token is never used by the browser or stored in git.
const file = new URL("./src/content.json", import.meta.url);
if (
  process.argv.includes("--if-authenticated") &&
  !process.env.CAREER_OWNER_ACCESS_TOKEN
)
  process.exit(0);

async function readSource() {
  if (process.argv.includes("--stdin")) {
    let input = "";
    stdin.setEncoding("utf8");
    for await (const chunk of stdin) input += chunk;
    return JSON.parse(input).source;
  }
  const token = process.env.CAREER_OWNER_ACCESS_TOKEN;
  if (!token) throw Error("No owner session");
  const res = await fetch(
    "https://obwktteidluebaksfhju.supabase.co/rest/v1/rpc/get_cv_source",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(6500),
      headers: {
        apikey: "sb_publishable_As7RE0LXG5Nc48SwuxQ_tg_KSm0zwqJ",
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: "{}",
    },
  );
  if (!res.ok) throw Error("Source unavailable");
  return (await res.json()).source;
}
try {
  const source = await readSource();
  if (
    !source ||
    !["employment_history", "skills", "background", "education_history"].some(
      (key) => source[key],
    )
  )
    throw Error("No usable profile");
  const out = Object.fromEntries(
    ["en", "pt"].map((locale) => [locale, publicProfile(source, locale)]),
  );
  const cv = Object.fromEntries(["en","pt"].map(locale=>[locale,publicProfile(source,locale,new Set(),"cv")]));
  if (
    [out.en, out.pt, cv.en, cv.pt].some(
      (cv) => !cv.name || !cv.headline.length || !cv.summary.length,
    )
  )
    throw Error("Incomplete profile");
  const tmp = new URL("./.content.tmp", import.meta.url);
  await writeFile(tmp, JSON.stringify({...out,cv}, null, 2) + "\n");
  await rename(tmp, file);
  console.log(
    "Public CV refreshed. Review src/content.json before publishing.",
  );
} catch {
  console.warn("Knowledge unavailable. Retaining existing public snapshot.");
  if (process.argv.includes("--required")) process.exitCode = 1;
}

