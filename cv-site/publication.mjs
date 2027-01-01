// The arrays in Knowledge own both facts and priority. Publication stores only numeric caps.
export const categories = [
  ["frontend","Frontend","Frontend"],
  ["backend","Backend & APIs","Backend e APIs"],
  ["databases","Data","Dados"],
  ["ai_and_llms","AI & LLMs","IA e LLMs"],
  ["programming_languages","Programming languages","Linguagens de programação"],
  ["tools_and_infrastructure","Tools & infrastructure","Ferramentas e infraestrutura"],
  ["integrations","Integrations","Integrações"],
  ["additional_recorded_experience","Additional skills","Outras habilidades"],
];
export function fingerprint(value) {
  const s = JSON.stringify(value) ?? "null";
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
export function localized(source, locale, value) {
  // Translation is tied to the exact source text, never to an item's identity or position.
  return source.cv_usage?.translations?.[locale]?.[fingerprint(value)] ?? value;
}
export function limit(source, output, section, key) {
  const settings = source.cv_usage?.limits?.[output];
  const n = key === undefined ? settings?.[section] : settings?.[section]?.[key];
  return Number.isSafeInteger(n) && n >= 0 && n <= 1000 ? n : 0;
}
export function publicationRows(source, output, section) {
  const input = source[section];
  return Array.isArray(input) ? input.slice(0, limit(source,output,section))
    .flatMap((row,index) => row && typeof row === "object" && !Array.isArray(row) ? [{row,index}] : []) : [];
}
export function publicationSkills(source, output, locale) {
  return categories.map(([key,en,pt]) => ({
    key, label:locale === "pt" ? pt : en,
    items: Array.isArray(source.skills?.[key]) ? source.skills[key].slice(0,limit(source,output,"skills",key))
      .flatMap((value,index) => typeof value === "string" && value.trim() ? [{value,index}] : []) : []
  })).filter(group => group.items.length);
}
