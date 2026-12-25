// Returns a clean link to the video, or "" if this isn't a YouTube video.
// Building our own link means nobody can make the server open some other website.
export function cleanYouTubeUrl(link: string): string {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return "";
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id = "";
  if (host === "youtu.be") id = url.pathname.split("/")[1] || "";
  if (host === "youtube.com") {
    const [, page, next] = url.pathname.split("/");
    id = page === "watch" ? url.searchParams.get("v") || "" : ["shorts", "live", "embed"].includes(page) ? next || "" : "";
  }
  return /^[\w-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : "";
}
