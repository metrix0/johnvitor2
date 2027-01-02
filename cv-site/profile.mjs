const source =
  "https://obwktteidluebaksfhju.supabase.co/functions/v1/website-profile";
async function fetchProfile() {
  const token = process.env.CV_PROFILE_READ_TOKEN;
  if (!token) throw Error("No profile configuration");
  const response = await fetch(source, {
    headers: { "x-profile-key": token },
    signal: AbortSignal.timeout(4500),
    redirect: "error",
  });
  if (!response.ok) throw Error("Profile unavailable");
  const payload = await response.json();
  for (const profile of [
    payload.en,
    payload.pt,
    payload.cv?.en,
    payload.cv?.pt,
  ]) {
    if (
      !profile?.name ||
      !profile.headline?.length ||
      !profile.summary?.length ||
      !Array.isArray(profile.jobs) ||
      !Array.isArray(profile.skills) ||
      !Array.isArray(profile.education)
    )
      throw Error("Invalid profile");
  }
  return payload;
}

// One read supplies both languages and both PDFs. Never memoize a failure.
let pending,
  recent,
  expires = 0;
export async function getProfile(context) {
  if (Date.now() < expires) return recent;
  pending ??= fetchProfile()
    .then((data) => {
      recent = data;
      expires = Date.now() + 15000;
      return data;
    })
    .finally(() => {
      pending = undefined;
    });
  // Keep a slow cold start useful to the next request without holding this page open.
  const read = pending;
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(resolve, 1600, null);
  });
  try {
    const result = await Promise.race([read, deadline]);
    if (!result) context?.waitUntil?.(read.catch(() => {}));
    return result;
  } finally {
    clearTimeout(timer);
  }
}
