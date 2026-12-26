export type VideoLink = {
  source: "youtube" | "facebook";
  id: string; // the video's ID, or "" when the link doesn't contain it (Facebook share links)
  key: string; // our own short name for this link, like "facebook/share/r/abc123"
  url: string;
};

// Works out which video a link goes to, or returns null if the AI can't open it from the link.
// We build our own clean link, so nobody can make the server open some other website,
// and the same video always gets the same name even if the link has extra tracking bits on it.
export function readVideoLink(link: string): VideoLink | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music|web|mbasic|touch)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  if (host === "youtu.be" || host === "youtube.com") return youTube(host, parts, url.searchParams);
  if (host === "facebook.com" || host === "fb.watch") return facebook(host, parts, url.searchParams);
  return null;
}

function youTube(host: string, parts: string[], search: URLSearchParams): VideoLink | null {
  let id = "";
  if (host === "youtu.be") id = parts[0] || "";
  else if (parts[0] === "watch") id = search.get("v") || "";
  else if (["shorts", "live", "embed"].includes(parts[0])) id = parts[1] || "";
  if (!/^[\w-]{11}$/.test(id)) return null;
  return { source: "youtube", id, key: `youtube/${id}`, url: `https://www.youtube.com/watch?v=${id}` };
}

function facebook(host: string, parts: string[], search: URLSearchParams): VideoLink | null {
  const isId = (text?: string | null) => /^\d{5,25}$/.test(text || "");
  const isCode = (text?: string | null) => /^[\w-]{5,120}$/.test(text || "");
  const other = (key: string, url: string): VideoLink => ({ source: "facebook", id: "", key: `facebook/${key}`, url });

  // fb.watch/abc123 and facebook.com/share/r/abc123 don't say which video they go to.
  if (host === "fb.watch") return isCode(parts[0]) ? other(`fb.watch/${parts[0]}`, `https://fb.watch/${parts[0]}/`) : null;
  if (parts[0] === "share") {
    const path = parts.slice(0, 3).join("/");
    return isCode(parts.at(-1)) && /^share\/([rvp]\/)?[\w-]+$/.test(path) ? other(path, `https://www.facebook.com/${path}/`) : null;
  }

  // facebook.com/reel/123, /watch?v=123, /video.php?v=123 and /somebody/videos/a-title/123
  let id: string | null = null;
  if (parts[0] === "reel") id = parts[1];
  else if (parts[0] === "watch" || parts[0] === "video.php") id = search.get("v");
  else if (parts.includes("videos")) id = parts.at(-1) || null;
  if (id && isId(id)) {
    const path = parts[0] === "reel" ? `reel/${id}/` : `watch/?v=${id}`;
    return { source: "facebook", id, key: `facebook/${id}`, url: `https://www.facebook.com/${path}` };
  }

  // Ordinary posts can have a video in them too. A link to a whole page doesn't count, because it isn't one video.
  if (parts[0] === "story.php" || parts[0] === "permalink.php") {
    const [post, page] = [search.get("story_fbid"), search.get("id")];
    return isCode(post) && isId(page) ? other(`post/${post}`, `https://www.facebook.com/permalink.php?story_fbid=${post}&id=${page}`) : null;
  }
  const post = parts.at(-1);
  const where = parts.slice(0, -1);
  if (["posts", "permalink"].some((word) => where.includes(word)) && isCode(post) && where.every((part) => /^[\w.-]+$/.test(part))) {
    return other(`post/${post}`, `https://www.facebook.com/${where.join("/")}/${post}/`);
  }
  return null;
}
