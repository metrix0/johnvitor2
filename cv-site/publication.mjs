// The arrays in Knowledge own both facts and priority. Publication stores only numeric caps.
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
// Each list owns its order. Skill-group limits travel with the group, not an ID or index.
export function publicationText(source, output, field, locale, start = 0, count = limit(source,output,field)) {
  const list = source.background?.[field];
  return Array.isArray(list) ? list.slice(start,start+count).flatMap((value,i) =>
    typeof value === "string" && value.trim() ? [{value:localized(source,locale,value),index:start+i}] : []) : [];
}
export function translatedItems(source, locale, input) {
  return Array.isArray(input) ? input.map(value=>localized(source,locale,value)) : [];
}
export function publicationSkills(source, output, locale) {
  return (Array.isArray(source.skills) ? source.skills : []).flatMap((group,index) => {
    if (!group || typeof group.label !== "string" || !Array.isArray(group.items)) return [];
    const n = group.limits?.[output];
    const count = Number.isSafeInteger(n) && n>=0 && n<=1000 ? n : 0;
    const items = group.items.slice(0,count).flatMap((value,index) =>
      typeof value === "string" && value.trim() ? [{value,index}] : []);
    return items.length ? [{index,label:localized(source,locale,group.label),items}] : [];
  });
}

// Knowledge stores partial ISO dates, not a redundant formatted period.
// YYYY and YYYY-MM preserve unknown month/day without inventing precision.
export function validHistoryDate(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(value)) return false;
  if (value.length !== 10) return true;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value;
}
const months = {
  en: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
  pt: ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"],
};
function dateLabel(value, locale) {
  return value.length === 4 ? value : months[locale][Number(value.slice(5,7))-1]+" "+value.slice(0,4);
}
export function historyPeriod(source, locale, row) {
  if (!validHistoryDate(row.start_date)) {
    // Compatibility for unmigrated fixtures and old clients only.
    return {value: localized(source, locale, row.period) ?? "", fields: ["period"]};
  }
  const end = validHistoryDate(row.end_date);
  const format = (language) => dateLabel(row.start_date,language)+"–"+(end ? dateLabel(row.end_date,language) : language==="pt" ? "Atual" : "Present");
  const english = format("en");
  const translation = localized(source,locale,english);
  return {value: translation !== english ? translation : format(locale==="pt"?"pt":"en"), fields: end ? ["start_date","end_date"] : ["start_date"]};
}
