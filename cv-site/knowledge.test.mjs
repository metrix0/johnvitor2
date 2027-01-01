import test from "node:test";
import assert from "node:assert/strict";
import { publicProfile, fingerprint } from "./knowledge.mjs";
import { videoId } from "./src/video.mjs";

const source = {
  background: {
    en: "I work on **reliable** systems.",
    headline: "Developer | TypeScript",
  },
  skills: { frontend: ["TypeScript"], evidence: "PRIVATE" },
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
    { employer: "PRIVATE", responsibilities: ["PRIVATE"] },
    {
      employer: "MediaLaunch",
      cv_id: "job-2",
      role: "Engineer",
      responsibilities: ["Shipped a dashboard."],
      internal: "PRIVATE",
    },
  ],
  projects: [{ name: "iMenu", metrics: { secret: "PRIVATE" }, stack: ["SQL"] }],
};
const build = (s, locale = "en") => publicProfile(s, locale);
test("approved fields update, private records never enter the website snapshot", () => {
  const cv = build(source);
  assert.equal(cv.role, "Developer | TypeScript");
  assert.equal(cv.proof, source.background.en);
  assert.deepEqual(
    [cv.city, cv.state, cv.country],
    ["Example", "SP", "Brazil"],
  );
  const changed = build({
    ...source,
    location: { city: "New", state: "RS", country: "Uruguay" },
    background: { en: "**Fresh** summary.\nSecond line.\nOther details." },
  });
  assert.deepEqual(
    [changed.city, changed.state, changed.country],
    ["New", "RS", "Uruguay"],
  );
  assert.equal(changed.proof, "**Fresh** summary.\nSecond line.");
  assert.equal(changed.intro, "Other details.");
  assert.equal(cv.skills[0][1], "TypeScript");
  assert.match(cv.education[0][1], /Computing.*2030/);
  assert.deepEqual(cv.jobs[0][3], ["Shipped a dashboard."]);
  assert.doesNotMatch(JSON.stringify(cv), /PRIVATE/);
});
test("translations follow their original value", () => {
  const translations = {
    pt: {
      "background.en": {
        hash: fingerprint(source.background.en),
        value: "Trabalho em sistemas confiáveis.",
      },
    },
  };
  const s = { ...source, cv_usage: { translations } };
  assert.equal(build(s, "pt").proof, "Trabalho em sistemas confiáveis.");
  assert.equal(
    build({ ...s, background: { en: "Changed summary" } }, "pt").proof,
    "Changed summary",
  );
});
test("missing and malformed fields stay empty, hidden items stay hidden", () => {
  assert.equal(build({}).proof, "");
  assert.equal(build({ background: { en: "<script>bad</script>" } }).proof, "");
  const cv = build({
    ...source,
    cv_usage: {
      en: {
        hidden: ["background.en"],
        row_order: { employment_history: [] },
        skill_groups: [],
      },
    },
  });
  assert.equal(cv.proof, "");
  assert.deepEqual(cv.skills, []);
  assert(!JSON.stringify(cv).includes("MediaLaunch"));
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
