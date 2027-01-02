import { page } from "../../cv-site/src/page.jsx";
import { getProfile } from "../../cv-site/profile.mjs";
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

export default async function handler(request, context) {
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
    const data = await getProfile(context);
    if (data) return await respond(data, true);
  } catch {
    // A failed read or render must not poison the CDN cache.
  }
  return respond(snapshot, false);
}
