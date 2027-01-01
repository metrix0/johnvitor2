import { page } from "../../cv-site/src/page.jsx";
import { resume } from "../../cv-site/src/resume.mjs";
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
async function fetchProfile(lang, pdf) {
  const token = process.env.CV_PROFILE_READ_TOKEN;
  if (!token) throw Error("No profile configuration");
  const response = await fetch(source, {
    headers: { "x-profile-key": token },
    signal: AbortSignal.timeout(4500),
    redirect: "error",
  });
  if (!response.ok) throw Error("Profile unavailable");
  const payload=await response.json();
  const profile = pdf?payload.cv?.[lang]:payload[lang];
  if (
    !profile?.name ||
    !Array.isArray(profile.jobs) ||
    !Array.isArray(profile.skills) ||
    !Array.isArray(profile.education)
  )
    throw Error("Invalid profile");
  return profile;
}
export default async function handler(request) {
  const path = new URL(request.url).pathname;
  const en = path.startsWith("/en") || path === "/cven.pdf";
  const lang = en ? "en" : "pt",
    pdf = path.endsWith(".pdf");
  async function respond(cv, live) {
    const headers = {
      "Content-Type": pdf ? "application/pdf" : "text/html; charset=utf-8",
      "Content-Language": en ? "en" : "pt-BR",
      "X-CV-Source": live ? "knowledge" : "fallback",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Netlify-CDN-Cache-Control": live
        ? "public, s-maxage=60, stale-while-revalidate=30"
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
    const body = pdf ? await resume(cv, en) : page(cv, en);
    return new Response(request.method === "HEAD" ? null : body, { headers });
  }
  try {
    return await respond(await fetchProfile(lang,pdf), true);
  } catch {
    return respond(pdf?(snapshot.cv?.[lang]??snapshot[lang]):snapshot[lang], false);
  }
}

