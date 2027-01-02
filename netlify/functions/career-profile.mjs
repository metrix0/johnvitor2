import { page } from "../../cv-site/src/page.jsx";
import snapshot from "../../cv-site/src/content.json";

export const config = {
  path: [
    "/",
    "/index.html",
    "/en",
    "/en/",
    "/en.html",
    "/cvbr.pdf",
    "/cven.pdf",
  ],
};

const source =
  "https://obwktteidluebaksfhju.supabase.co/functions/v1/website-profile";
async function fetchProfile() {
  const token = process.env.CV_PROFILE_READ_TOKEN;
  if (!token) throw Error("No profile configuration");
  const response = await fetch(source, {
    headers: { "x-profile-key": token },
    signal: AbortSignal.timeout(1600),
    redirect: "error",
  });
  if (!response.ok) throw Error("Profile unavailable");
  const payload = await response.json();
  for (const profile of [
    payload.en,
    payload.pt,
    payload.cv?.en,
    payload.cv?.pt,
  ]) {
    if (
      !profile?.name ||
      !profile.headline?.length ||
      !profile.summary?.length ||
      !Array.isArray(profile.jobs) ||
      !Array.isArray(profile.skills) ||
      !Array.isArray(profile.education)
    )
      throw Error("Invalid profile");
  }
  return payload;
}

// One read supplies both languages and both PDFs. Never memoize a failure.
let pending,
  recent,
  expires = 0;
async function getProfile() {
  if (Date.now() < expires) return recent;
  pending ??= fetchProfile()
    .then((data) => {
      recent = data;
      expires = Date.now() + 15000;
      return data;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}

export default async function handler(request) {
  const start = performance.now();
  const path = new URL(request.url).pathname;
  const en = path.startsWith("/en") || path === "/cven.pdf";
  const lang = en ? "en" : "pt",
    pdf = path.endsWith(".pdf");
  async function respond(data, live) {
    const cv = pdf ? data.cv[lang] : data[lang];
    const loaded = performance.now();
    const headers = {
      "Content-Type": pdf ? "application/pdf" : "text/html; charset=utf-8",
      "Content-Language": en ? "en" : "pt-BR",
      "X-CV-Source": live ? "knowledge" : "fallback",
      "Cache-Control": "public, max-age=0, must-revalidate",
      // Campaign parameters don't change the CV. Reserve ?v= for explicit revisions.
      "Netlify-Vary": "query=v",
      "Netlify-CDN-Cache-Control": live
        ? "public, durable, s-maxage=60, stale-while-revalidate=600"
        : "no-store",
    };
    if (pdf) {
      headers["Content-Disposition"] =
        'inline; filename="Joao-Almeida-' +
        (en ? "Resume" : "Curriculo") +
        '.pdf"';
      headers.Link =
        "<https://johnvitor.com/" + (en ? "en" : "") + '>; rel="canonical"';
    }
    const body = pdf
      ? await (await import("../../cv-site/src/resume.mjs")).resume(cv, en)
      : page(cv, en);
    headers["Server-Timing"] =
      "profile;dur=" +
      Math.round(loaded - start) +
      ", render;dur=" +
      Math.round(performance.now() - loaded);
    return new Response(request.method === "HEAD" ? null : body, { headers });
  }
  try {
    return await respond(await getProfile(), true);
  } catch {
    return respond(snapshot, false);
  }
}
