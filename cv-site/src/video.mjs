// Accept an ID or a shared YouTube URL. Never use an arbitrary URL as an iframe src.
export function videoId(value) {
  if (typeof value !== "string") return "";
  const valid = (id) => (/^[\w-]{11}$/.test(id || "") ? id : "");
  if (valid(value.trim())) return value.trim();
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port)
      return "";
    const host = url.hostname.replace(/^www\./, "");
    const [, first, second] = url.pathname.split("/");
    if (host === "youtu.be") return valid(first);
    if (
      !["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)
    )
      return "";
    if (first === "watch") return valid(url.searchParams.get("v"));
    if (["embed", "shorts", "live"].includes(first)) return valid(second);
  } catch {}
  return "";
}
