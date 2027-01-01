// Shared with carreer-system/lib/website-knowledge.mjs. Never export the raw owner RPC payload.
const strings = (xs) =>
  Array.isArray(xs) ? xs.filter((x) => typeof x === "string") : [];
const rows = (xs) =>
  Array.isArray(xs)
    ? xs.filter((x) => x && typeof x === "object" && !Array.isArray(x))
    : [];
function text(value, max = 500, markdown = false) {
  if (typeof value !== "string") return "";
  let s = value
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/__|\x60/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!markdown) s = s.replaceAll("**", "");
  return s.length <= max &&
    !/[<>@]|https?:|\b(?:password|secret|token)\b|\d{8}/i.test(s)
    ? s
    : "";
}
export function fingerprint(value) {
  const s = JSON.stringify(value) ?? "null";
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
const employers = [
  ["imenu", /^imenu$/i],
  ["engravida", /^(?:Clínicas )?Engravida$/i],
  ["auin", /^UNESP Innovation Agency \(AUIN\)$/i],
  ["medialaunch", /^MediaLaunch$/i],
];
const schools = [/UNESP/i, /ETEC/i];
const categories = [
  "frontend",
  "backend",
  "databases",
  "tools_and_infrastructure",
  "integrations",
  "ai_and_llms",
  "programming_languages",
];
export function publicProfile(source, locale, used = new Set()) {
  const usage = source.cv_usage ?? {},
    prefs = usage[locale] ?? {};
  const hidden = new Set(strings(prefs.hidden));
  const cv = {
    proof: "",
    intro: "",
    role: "",
    name: "",
    github: "",
    linkedin: "",
    languages: "",
    skills: [],
    jobs: [],
    education: [],
  };
  function local(path, value) {
    if (hidden.has(path)) return;
    const entry = usage.translations?.[locale]?.[path];
    return entry?.hash === fingerprint(value) ? entry.value : value;
  }
  function read(path, raw, max, mark = path) {
    const value = text(local(path, raw), max);
    if (value) used.add(mark);
    return value;
  }
  cv.availability =
    locale === "pt"
      ? "Busco vaga em tempo integral"
      : "Open to full-time roles";
  const display = read("candidate", source.candidate, 75);
  if (display) cv.name = display;
  for (const [key, pattern] of [
    ["github", /^https:\/\/(?:www\.)?github\.com\/[\w-]+\/?$/],
    ["linkedin", /^https:\/\/(?:www\.)?linkedin\.com\/in\/[\w-]+\/?$/],
  ]) {
    const path = "contact." + key;
    const link = local(path, source.contact?.[key]);
    if (typeof link === "string" && pattern.test(link)) {
      cv[key] = link;
      used.add(path);
    } else if (hidden.has(path)) cv[key] = "";
  }
  const headline = read(
    "background.headline",
    source.background?.headline,
    120,
  );
  if (headline) cv.role = headline;
  if (hidden.has("background.headline"))
    cv.role =
      locale === "pt" ? "Desenvolvedor de software" : "Software Developer";
  // Preserve paragraph breaks and emphasis without injecting source HTML.
  const raw = local("background.en", source.background?.en);
  const lines =
    typeof raw === "string"
      ? raw
          .split(/\r?\n/)
          .map((s) => text(s, 600, true))
          .filter(Boolean)
      : [];
  if (lines.length) {
    used.add("background.en");
    cv.proof = lines.slice(0, 2).join("\n");
    cv.intro = lines.slice(2).join(" ");
  } else if (hidden.has("background.en")) {
    cv.proof = "";
    cv.intro = "";
  }
  for (const key of ["city", "state", "country"]) {
    const path = "location." + key;
    const value = read(path, source.location?.[key], 60);
    cv[key] =
      locale === "pt" && key === "country" && value === "Brazil"
        ? "Brasil"
        : value;
  }
  const address = local(
    "contact.recruitment_email",
    source.contact?.recruitment_email,
  );
  if (
    typeof address === "string" &&
    /^[a-z0-9._+-]+@johnvitor\.com$/i.test(address)
  ) {
    used.add("contact.recruitment_email");
    cv.email = address;
  } else cv.email = "";
  const url = local("contact.portfolio", source.contact?.portfolio);
  if (
    typeof url === "string" &&
    /^https:\/\/(www\.)?johnvitor\.com\/?$/.test(url)
  ) {
    cv.portfolio = url.replace(/\/$/, "");
    used.add("contact.portfolio");
  }
  const english = read("languages.english", source.languages?.english, 65);
  if (english)
    cv.languages = english.replace(
      /^Fluent English \(self-reported\)$/,
      "Fluent in English",
    );
  if (hidden.has("languages.english")) cv.languages = "";

  function selected(section, identify) {
    const input = source[section];
    if (!Array.isArray(input)) return;
    const order = prefs.row_order?.[section];
    const chosen = [];
    input.forEach((row, index) => {
      if (!row || typeof row !== "object") return;
      const key = identify(row);
      if (!key) return;
      const id = row.cv_id || section + ":" + index;
      const position = Array.isArray(order) ? order.indexOf(id) : index;
      if (position < 0) return;
      const prefix = section + "." + id + ".",
        mark = section + "." + index + ".";
      const field = (k, max) => read(prefix + k, row[k], max, mark + k);
      chosen.push({ position, key, field, prefix, mark, row });
    });
    return chosen.sort((a, b) => a.position - b.position);
  }
  const jobs = selected(
    "employment_history",
    (row) => employers.find(([, pattern]) => pattern.test(row.employer))?.[0],
  );
  if (jobs) {
    cv.jobs = [];
    for (const { key, field, prefix, mark, row } of jobs) {
      if (hidden.has(prefix + "employer")) continue;
      const name = field("employer", 75);
      if (!name) continue;
      const items = strings(
        local(prefix + "responsibilities", row.responsibilities),
      )
        .map((s) => text(s, 540))
        .filter(Boolean);
      if (items.length) used.add(mark + "responsibilities");
      cv.jobs.push([name, field("role", 100), field("period", 48), items, key]);
    }
  }
  const education = selected("education_history", (row) =>
    schools.some((pattern) => pattern.test(row.institution)),
  );
  if (education) {
    cv.education = [];
    for (const { field, prefix } of education) {
      if (hidden.has(prefix + "institution")) continue;
      const name = field("institution", 100);
      if (name)
        cv.education.push([
          name,
          [field("course", 180), field("period", 50)]
            .filter(Boolean)
            .join(" · "),
        ]);
    }
  }
  if (source.skills) {
    const saved = Array.isArray(prefs.skill_groups);
    const groups = saved
      ? rows(prefs.skill_groups)
      : categories.map((key) => ({
          label: key.replaceAll("_", " "),
          refs: strings(source.skills?.[key]).map((value) => ({ key, value })),
        }));
    cv.skills = [];
    for (const group of groups) {
      const label = text(group.label, 80);
      if (!label) continue;
      const terms = new Set();
      for (const { key, value } of rows(group.refs)) {
        if (
          !categories.includes(key) ||
          !Array.isArray(source.skills[key]) ||
          typeof value !== "string"
        )
          continue;
        const index = source.skills[key].indexOf(value);
        if (index < 0) continue;
        const term = read(
          "skills." + key + "." + value,
          value,
          80,
          "skills." + key + "." + index,
        );
        if (term) terms.add(term);
      }
      if (terms.size) cv.skills.push([label, [...terms].join(", ")]);
    }
  }
  return cv;
}
export function websiteUsedPaths(source) {
  const used = new Set();
  for (const locale of ["en", "pt"]) publicProfile(source, locale, used);
  return used;
}
