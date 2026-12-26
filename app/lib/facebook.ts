import { Stop } from "./server";
import type { VideoNotes } from "./readRecipe";
import { readVideoLink, type VideoLink } from "./videoLink";

// Facebook doesn't let the AI open its videos, so we ask Apify, a service that reads public Facebook posts.
// It gives us a link to the video file, which only works for a short time. We download it and never save that link.

const ACTOR = "apify~facebook-posts-scraper";
const MAX_COST_USD = 0.02; // Apify stops a run that would cost more. A normal one is about $0.006.
const MAX_BYTES = 100 * 1024 * 1024;

type FacebookVideo = { videoId: string; fileUrl: string; notes: VideoNotes };

export async function findFacebookVideo(link: VideoLink): Promise<FacebookVideo> {
  console.log(`Apify: opening ${link.key} (about $0.006)`);
  const response = await fetch(
    `https://api.apify.com/v2/actors/${ACTOR}/run-sync-get-dataset-items?timeout=55&maxTotalChargeUsd=${MAX_COST_USD}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.APIFY_TOKEN}` },
      body: JSON.stringify({ startUrls: [{ url: link.url }], resultsLimit: 1 }),
      signal: AbortSignal.timeout(60_000),
    },
  );
  if (!response.ok) throw new Error(`Apify answered ${response.status}: ${(await response.text()).slice(0, 300)}`);

  const post = (await response.json())?.[0];
  const reel = post?.short_form_video_context;
  const fileUrl = findText(reel?.playback_video, "browser_native_sd_url") || findText(post, "browser_native_sd_url")
    || findText(post, "browser_native_hd_url");
  if (!fileUrl) {
    // Private and deleted posts come back without a video. The log shows what Apify said.
    console.error(`Apify: no video in ${link.key}.`, JSON.stringify(post?.error || post?.errorDescription || Object.keys(post || {})).slice(0, 300));
    throw new Stop("We couldn't open this Facebook video. It may be private, deleted, or not a video.");
  }

  const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 4000) : "");
  const about = reel?.video?.seo_llm_content;
  // If this post is a reel, its address has the video's ID in it.
  const idFromAddress = readVideoLink(text(post.url))?.id;
  const videoId = [link.id, idFromAddress, reel?.video?.id, reel?.playback_video?.id, post.postId]
    .map((id) => String(id || "")).find((id) => /^\d{5,25}$/.test(id));
  if (!videoId) throw new Error("Apify didn't say which video this is");
  return {
    videoId,
    fileUrl,
    notes: { caption: text(post.message?.text) || text(post.text), title: text(about?.title), summary: text(about?.summary) },
  };
}

// Looks through everything inside a post for a field with this name. Reels and ordinary videos keep it in different places.
function findText(data: unknown, field: string): string {
  if (!data || typeof data !== "object") return "";
  const value = (data as Record<string, unknown>)[field];
  if (typeof value === "string" && value) return value;
  for (const inside of Object.values(data)) {
    const found = findText(inside, field);
    if (found) return found;
  }
  return "";
}

export async function downloadVideo(fileUrl: string): Promise<Blob> {
  const { protocol, hostname } = new URL(fileUrl);
  // Only ever download from Facebook's own video servers.
  if (protocol !== "https:" || !/(^|\.)(fbcdn\.net|facebook\.com)$/.test(hostname)) throw new Error(`Unexpected video address: ${hostname}`);
  const response = await fetch(fileUrl, { redirect: "error", signal: AbortSignal.timeout(40_000), cache: "no-store" });
  if (!response.ok) throw new Error(`Facebook answered ${response.status} for the video file`);
  if (Number(response.headers.get("content-length")) > MAX_BYTES) throw new Stop("This video is too big for us to read.", false);
  const video = await response.blob();
  console.log(`Facebook: downloaded ${(video.size / 1024 / 1024).toFixed(1)} MB`);
  return video;
}
