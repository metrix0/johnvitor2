import test from "node:test";
import assert from "node:assert/strict";
import { getProfile } from "./profile.mjs";

test("share one read across all routes, recover after failures and reuse late results", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100 });
  const previous = process.env.CV_PROFILE_READ_TOKEN;
  process.env.CV_PROFILE_READ_TOKEN = "fixture";
  t.after(() => {
    if (previous === undefined) delete process.env.CV_PROFILE_READ_TOKEN;
    else process.env.CV_PROFILE_READ_TOKEN = previous;
  });
  const profile = {
    name: "Test",
    headline: ["Engineer"],
    summary: ["Intro"],
    skills: [],
    jobs: [],
    education: [],
  };
  const data = { en: profile, pt: profile, cv: { en: profile, pt: profile } };
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json(data),
  );
  request.mock.mockImplementationOnce(
    async () => new Response(null, { status: 503 }),
  );
  await assert.rejects(getProfile(), /unavailable/);
  request.mock.mockImplementationOnce(async () =>
    Response.json({ ...data, cv: {} }),
  );
  await assert.rejects(getProfile(), /Invalid/);
  const responses = await Promise.all([
    getProfile(),
    getProfile(),
    getProfile(),
  ]);
  for (const response of responses) assert.deepEqual(response, data);
  assert.equal(await getProfile(), responses[0]);
  assert.equal(request.mock.callCount(), 3);

  t.mock.timers.tick(15001);
  const slow = Promise.withResolvers();
  request.mock.mockImplementationOnce(() => slow.promise);
  let background;
  const load = getProfile({
    waitUntil(promise) {
      background = promise;
    },
  });
  t.mock.timers.tick(1600);
  assert.equal(await load, null);
  assert.ok(background);
  const updated = { ...data, en: { ...profile, name: "Updated" } };
  slow.resolve(Response.json(updated));
  await background;
  assert.deepEqual(await getProfile(), updated);
  assert.equal(request.mock.callCount(), 4);
});
