// Only this allowlist crosses the boundary from the owner's Knowledge to the public CV.
// Keep all other fields (especially identity, recruiting contacts and preferences) private.
const strings = (xs) =>
  Array.isArray(xs) ? xs.filter((x) => typeof x === "string") : [];
const rows = (xs) =>
  Array.isArray(xs) ? xs.filter((x) => x && typeof x === "object") : [];
function text(input, max = 500) {
  if (typeof input !== "string") return "";
  const clean = input
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\*\*|__|\x60/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length <= max &&
    !/[<>@]|https?:|\b(?:password|secret|token)\b|\d{8}/i.test(clean)
    ? clean
    : "";
}
// Same translation invalidation as carreer-system/app/cv/knowledge.ts.
export function fingerprint(value) {
  const s = JSON.stringify(value) ?? "null";
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
const localizations = (source, locale) => {
  const usage = source.cv_usage ?? {};
  const prefs = usage[locale] ?? {};
  const hidden = new Set(strings(prefs.hidden));
  const visible = (path) => !hidden.has(path);
  function local(path, value, neutral = false) {
    if (!visible(path)) return undefined;
    const translated = usage.translations?.[locale]?.[path];
    if (translated?.hash === fingerprint(value)) return translated.value;
    return locale === "en" || neutral ? value : undefined;
  }
  function find(section, field, pattern) {
    const list = Array.isArray(source[section]) ? source[section] : [];
    const index = list.findIndex((r) => pattern.test(r?.[field]));
    const row = list[index];
    if (!row) return {};
    const ref = row.cv_id || section + ":" + index;
    const order = prefs.row_order?.[section];
    if (Array.isArray(order) && !order.includes(ref)) return { hidden: true };
    const read = (key, neutral = false) =>
      local(section + "." + ref + "." + key, row[key], neutral);
    return { read, row, path: section + "." + index };
  }
  return { local, find, visible, prefs };
};

export function publicProfile(source, locale, base, used = new Set()) {
  const en = locale === "en";
  const cv = structuredClone(base);
  // Tags describe the next refresh, including source text with reviewed short edits.
  const { local, find, visible, prefs } = localizations(source, locale);
  const role = text(
    local("background.headline", source.background?.headline),
    120,
  )
    .split("|")[0]
    .trim();
  if (role) used.add("background.headline");
  cv.role = visible("background.headline")
    ? role || cv.role
    : en
      ? "Software Developer"
      : "Desenvolvedor de software";
  const summary = text(local("background.en", source.background?.en));
  if (summary) used.add("background.en");
  // Use the shorter first-person edit only while the matching source wording is unchanged.
  if (!visible("background.en")) cv.intro = "";
  else if (summary && fingerprint(summary) !== (en ? "20beb326" : "82a70217"))
    cv.intro = summary;
  if (!visible("languages.english")) cv.languages = "";
  else {
    const english = text(
      local("languages.english", source.languages?.english),
      55,
    );
    if (english) used.add("languages.english");
    if (english)
      cv.languages = english.replace(
        /^Fluent English \(self-reported\)$/,
        "Fluent in English",
      );
  }
  const country =
    visible("location.country") && text(source.location?.country, 48);
  if (country && en) used.add("location.country");
  if (country && en) cv.country = country;
  if (!visible("location.country")) cv.country = "";
  const imenu = find("projects", "name", /^imenu$/i);
  if (imenu.read) {
    const stack = strings(imenu.read("stack", true))
      .slice(0, 9)
      .map((x) => text(x, 45))
      .filter(Boolean);
    if (stack.length) {
      used.add(imenu.path + ".name");
      used.add(imenu.path + ".stack");
    }
    cv.productStack = stack.map((s) =>
      !en && s === "Payment APIs" ? "APIs de pagamento" : s,
    );
  } else if (imenu.hidden) cv.productStack = [];
  const jobs = [
    [/^(?:Clínicas )?Engravida$/i, en ? "559b15b0" : "285a3266"],
    [/^MediaLaunch$/i, en ? "9efe439e" : "6c936f6f"],
  ];
  cv.jobs = cv.jobs.flatMap((entry, i) => {
    if (i === 0) return [entry]; // Founder role & metrics are CV-confirmed, absent from employment_history.
    const [pattern, edited] = jobs[i - 1];
    const { hidden, read, row, path } = find(
      "employment_history",
      "employer",
      pattern,
    );
    if (hidden) return [];
    if (read) {
      const fields = [
        ["employer", text(read("employer", true), 65)],
        ["role", text(read("role"), 80)],
        [
          "period",
          text(read("period", /^\d{4}\s*[–-]\s*\d{4}$/.test(row.period)), 40),
        ],
      ];
      fields.forEach(([key, value], j) => {
        if (value) {
          entry[j] = value;
          used.add(path + "." + key);
        }
      });
      const bullets = strings(read("responsibilities"))
        .map((x) => text(x, 360))
        .filter(Boolean);
      if (bullets.length) used.add(path + ".responsibilities");
      if (bullets.length && fingerprint(bullets) !== edited)
        entry[3] = bullets.slice(0, 4);
    }
    return [entry];
  });
  cv.education = cv.education.flatMap((entry, i) => {
    const { read, hidden, path } = find(
      "education_history",
      "institution",
      i === 0 ? /UNESP/i : /ETEC/i,
    );
    if (hidden) return [];
    if (read) {
      const degree = text(read("course"), 100);
      const period = text(read("period", true), 40);
      if (degree && period) {
        const kind = i === 0 ? (en ? "BSc in " : "Bacharelado em ") : "";
        const label =
          i === 0 ? (en ? "Expected " : "Previsão de conclusão em ") : "";
        const end = period.match(/\d{4}$/)?.[0];
        if (end) {
          entry[1] = kind + degree + " · " + label + end;
          used.add(path + ".course");
          used.add(path + ".period");
          used.add(path + ".institution");
        }
      }
    }
    return [entry];
  });
  const allowed = Array.isArray(prefs.skill_groups)
    ? new Set(
        rows(prefs.skill_groups).flatMap((g) =>
          rows(g.refs).map((r) => r.key + ":" + r.value),
        ),
      )
    : null;
  const groups = [
    ["frontend"],
    ["backend", "databases"],
    ["tools_and_infrastructure"],
    ["ai_and_llms", "integrations"],
    ["programming_languages"],
  ];
  cv.skills = groups.flatMap((keys, i) => {
    const terms = [];
    for (const k of keys) {
      const items = source.skills?.[k];
      if (!Array.isArray(items)) continue;
      items.forEach((item, index) => {
        const term = text(item, 48);
        if (
          !term ||
          terms.length >= 9 ||
          terms.includes(term) ||
          (allowed && !allowed.has(k + ":" + item)) ||
          (!en && /^AI |^LLM /.test(term))
        )
          return;
        used.add("skills." + k + "." + index);
        terms.push(term);
      });
    }
    const label =
      cv.skills[i]?.[0] || (en ? "Programming languages" : "Linguagens");
    if (!terms.length) return !allowed && cv.skills[i] ? [cv.skills[i]] : [];
    return [[label, terms.join(", ")]];
  });
  return cv;
}

// The Knowledge dashboard uses this same projection, without any public copy or secrets.
// Keep this file identical to carreer-system/lib/website-knowledge.mjs.
export function websiteUsedPaths(source) {
  const used = new Set();
  const shape = { jobs: [[], [], []], education: [[], []], skills: [] };
  for (const locale of ["en", "pt"]) publicProfile(source, locale, shape, used);
  return used;
}
