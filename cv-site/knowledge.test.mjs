import test from "node:test";
import assert from "node:assert/strict";
import { publicProfile, fingerprint } from "./knowledge.mjs";
import { videoId } from "./src/video.mjs";

const source = {
  background: {
    summary: ["I work on **reliable** systems."],
    headline: ["Developer", "TypeScript"],
  },
  skills: [{label:"Frontend",items:["TypeScript"],limits:{website:1,cv:1}}],
  location: {
    city: "Example",
    state: "SP",
    country: "Brazil",
    address: "PRIVATE",
  },
  compensation: { annual: "PRIVATE" },
  contact: { recruitment_email: "PRIVATE", phone: "PRIVATE" },
  education_history: [
    { course: "Computing", institution: "UNESP", period: "2020–2030" },
  ],
  employment_history: [
    {
      employer: "MediaLaunch",
      role: "Engineer",
      responsibilities: ["Shipped a dashboard."],
      internal: "PRIVATE",
    },
  ],
  projects: [{ name: "Demo", description:"Example", source_url:"https://github.com/example/demo", metrics: { secret: "PRIVATE" }}],
  cv_usage:{limits:{website:{employment_history:1,education_history:1,projects:1,summary:2,headline:2,experience_summary:{start:2,count:1}},cv:{employment_history:0,education_history:1,projects:0,summary:2,headline:2,experience_summary:{start:2,count:1}}}},
};
const build = (s, locale = "en") => publicProfile(s, locale);
test("approved fields update, private records never enter the website snapshot", () => {
  const cv = build(source);
  assert.equal(cv.headline.join(" | "), "Developer | TypeScript");
  assert.deepEqual(cv.summary, source.background.summary);
  assert.deepEqual(
    [cv.city, cv.state, cv.country],
    ["Example", "SP", "Brazil"],
  );
  const changed = build({
    ...source,
    location: { city: "New", state: "RS", country: "Uruguay" },
    background: { summary: ["**Fresh** summary.","Second line.","Other details."] },
  });
  assert.deepEqual(
    [changed.city, changed.state, changed.country],
    ["New", "RS", "Uruguay"],
  );
  assert.deepEqual(changed.summary, ["**Fresh** summary.","Second line."]);
  assert.deepEqual(changed.experience_summary, ["Other details."]);
  assert.deepEqual(cv.skills[0][1], ["TypeScript"]);
  assert.match(cv.education[0][1], /Computing.*2030/);
  assert.deepEqual(cv.jobs[0][3], ["Shipped a dashboard."]);
  assert.doesNotMatch(JSON.stringify(cv), /PRIVATE/);
});
test("translations follow their original value", () => {
  const translations = {
    pt: {
      [fingerprint(source.background.summary[0])]: "Trabalho em sistemas confiáveis.",
    },
  };
  const s = { ...source, cv_usage: { ...source.cv_usage,translations } };
  assert.deepEqual(build(s, "pt").summary, ["Trabalho em sistemas confiáveis."]);
  assert.deepEqual(
    build({ ...s, background: { summary: ["Changed summary"] } }, "pt").summary,
    ["Changed summary"],
  );
});
test("missing and malformed fields stay empty, hidden items stay hidden", () => {
  assert.deepEqual(build({}).summary, []);
  assert.deepEqual(build({...source, background: { summary: ["<script>bad</script>"] } }).summary, []);
  const cv = build({...source,skills:[{...source.skills[0],limits:{website:0}}],cv_usage:{limits:{website:{employment_history:0}}}});
  assert.deepEqual(cv.skills, []);
  assert(!JSON.stringify(cv).includes("MediaLaunch"));
  const updated=build({...source,employment_history:[{employer:"Future company",role:"New role"},...source.employment_history]});
  assert.equal(updated.jobs[0][0],"Future company");
  assert.equal(updated.projects[0].source_url,"https://github.com/example/demo");
  assert.equal(publicProfile(source,"en",new Set(),"cv").jobs.length,0);
});
test("only known YouTube hosts and valid IDs enable playback", () => {
  const id = "abcDEF_12-3";
  for (const value of [
    id,
    "https://www.youtube.com/watch?v=" + id + "&t=1",
    "https://youtu.be/" + id,
    "https://youtube.com/shorts/" + id,
    "https://www.youtube-nocookie.com/embed/" + id,
  ])
    assert.equal(videoId(value), id);
  for (const value of [
    "",
    null,
    "https://evil.example/" + id,
    "https://youtube.com.evil.example/watch?v=" + id,
    "javascript:void(0)",
    "https://youtu.be/bad",
  ])
    assert.equal(videoId(value), "");
});

