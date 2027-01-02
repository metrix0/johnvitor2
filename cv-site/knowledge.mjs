// Shared with carreer-system/lib/website-knowledge.mjs. Never export the raw owner RPC payload.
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
import { localized, publicationRows, publicationSkills, publicationText, translatedItems, limit, historyPeriod } from "./publication.mjs";
export { fingerprint } from "./publication.mjs";
// These keys select optional website icons only; they never select or order content.
const employerKeys = [
  ["imenu", /^imenu$/i], ["engravida", /^(?:Clínicas )?Engravida$/i],
  ["auin", /^UNESP Innovation Agency \(AUIN\)$/i], ["medialaunch", /^MediaLaunch$/i],
];
export function publicProfile(source, locale, used = new Set(), output = "website") {
  const cv = {
    summary: [],
    experience_summary: [],
    headline: [],
    name: "",
    github: "",
    linkedin: "",
    languages: "",
    skills: [],
    jobs: [],
    education: [],
    projects: [],
  };
  function local(_path, value) { return localized(source,locale,value); }
  function read(path, raw, max, mark = path) {
    const value = text(local(path, raw), max);
    if (value) used.add(mark);
    return value;
  }
  cv.availability = read("availability.public_label", source.availability?.public_label, 100);
  function readPeriod(path, row) {
    const period = historyPeriod(source,locale,row);
    const value = text(period.value,50);
    if(value) for(const field of period.fields) used.add(path+field);
    return value;
  }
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
    } else cv[key] = "";
  }
  function rows(field,start,count) {
    return publicationText(source,output,field,locale,start,count).flatMap(({value,index})=>{
      const clean=text(value,600,field==="summary");
      if(!clean)return [];
      used.add("background."+field+"."+index);
      return [clean];
    });
  }
  cv.headline=rows("headline",0,limit(source,output,"headline"));
  cv.summary=rows("summary",0,limit(source,output,"summary"));
  // Independent explicit range for the existing experience introduction, never all remaining rows.
  if(output==="website") {
    const start=limit(source,output,"experience_summary","start");
    const count=limit(source,output,"experience_summary","count");
    cv.experience_summary=rows("summary",start,count);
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

  for (const {row,index} of publicationRows(source,output,"employment_history")) {
    const mark = "employment_history."+index+".";
    const employer = read(mark+"employer",row.employer,75);
    const role = read(mark+"role",row.role,100);
    if (!employer && !role) continue;
    const key = employerKeys.find(([,pattern])=>pattern.test(employer))?.[0] ||
      (employer || role).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    const name = employer || (locale==="pt"?"Autônomo":"Freelance");
    const items = translatedItems(source,locale,row.responsibilities).flatMap((s,i)=>{
      const value=text(s,540);if(!value)return [];
      used.add(mark+"responsibilities."+i);return [value];
    });
    cv.jobs.push([name,role,readPeriod(mark,row),items,key]);
  }
  for (const {row,index} of publicationRows(source,output,"education_history")) {
    const mark = "education_history."+index+".";
    const name = read(mark+"institution",row.institution,100);
    if(name) cv.education.push([name,[read(mark+"course",row.course,180),readPeriod(mark,row)].filter(Boolean).join(" · ")]);
  }
  for (const {index:groupIndex,label,items} of publicationSkills(source,output,locale)) {
    const prefix="skills."+groupIndex;
    const name=text(label,100);
    const terms=items.map(({value,index})=>read(prefix+".items."+index,value,80)).filter(Boolean);
    if(name&&terms.length) {used.add(prefix+".label");cv.skills.push([name,[...new Set(terms)]]);}
  }
  for (const {row,index} of publicationRows(source,output,"projects")) {
    const mark="projects."+index+".";
    const name=read(mark+"name",row.name,100);
    if(!name)continue;
    const project={name,description:read(mark+"description",row.description,600),emoji:read(mark+"emoji",row.emoji,12)};
    for(const key of ["url","source_url"]){
      try {
        const value=row[key],url=new URL(value);
        if(url.protocol==="https:"&&!url.username&&!url.password&&!url.search&&!url.hash){
          project[key]=value;used.add(mark+key);
          project[key+"_label"]=read(mark+key+"_label",row[key+"_label"],80);
        }
      }catch{}
    }
    cv.projects.push(project);
  }
  return cv;
}
export function websiteUsedPaths(source) {
  const used = new Set();
  for (const locale of ["en", "pt"]) publicProfile(source, locale, used);
  return used;
}

