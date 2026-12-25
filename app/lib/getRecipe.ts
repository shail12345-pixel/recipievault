import { ingredientLine } from "./ingredients";
import { MAX_VIDEO_BYTES, MAX_VIDEO_MB } from "./limits";
import type { AiRecipe } from "./readRecipe";

// The phone's side of getting a recipe from a video. It talks to our server, and uploads videos to Google.

export type Draft = { name: string; ingredients: string[]; steps: string[] };

// An error with a message that's fine to show on screen.
export class Problem extends Error {
  // False when the video itself is the problem, so sending the same one again won't help.
  constructor(message: string, readonly canRetry = true) { super(message); }
}

async function ask(path: string, signal: AbortSignal, body?: object) {
  const response = await fetch(path, body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal }
    : { signal });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Problem(result.error || "Something went wrong. Please try again.", ![413, 422].includes(response.status));
  }
  return result;
}

// video is { url } for YouTube, or { file } for an uploaded video.
export async function getRecipe(video: { url: string } | { file: string }, signal: AbortSignal): Promise<Draft> {
  const recipe: AiRecipe = await ask("/api/recipe", signal, video);
  return { name: recipe.name, ingredients: recipe.ingredients.map(ingredientLine), steps: recipe.steps };
}

// Google's name for each kind of video. iPhones call theirs "quicktime" or .mov.
function videoType(file: File): string {
  const kind = `${file.type} ${file.name}`.toLowerCase();
  if (/quicktime|\.mov$/.test(kind)) return "video/mov";
  if (/webm/.test(kind)) return "video/webm";
  if (/3gpp|\.3gp$/.test(kind)) return "video/3gpp";
  return /mp4|\.m4v$/.test(kind) ? "video/mp4" : "";
}

// Uploads the video and returns the name Google knows it by.
export async function uploadVideo(file: File, signal: AbortSignal, onProgress: (percent: number) => void): Promise<string> {
  const type = videoType(file);
  if (!type) throw new Problem("That file isn't a video we can read. Please choose a screen recording.");
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Problem(`This video is ${Math.round(file.size / 1024 / 1024)} MB, and the limit is ${MAX_VIDEO_MB} MB. Please make a shorter recording.`);
  }
  const { name, uploadUrl } = await ask("/api/upload", signal, { size: file.size, type });
  await sendFile(uploadUrl, file, signal, onProgress);
  return name;
}

// fetch() can't report upload progress, so this uses the older XMLHttpRequest.
function sendFile(url: string, file: File, signal: AbortSignal, onProgress: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const failed = () => reject(new Problem("The upload stopped. Check your internet and try again. Wi-Fi works best."));
    const upload = new XMLHttpRequest();
    upload.open("POST", url);
    upload.setRequestHeader("X-Goog-Upload-Offset", "0");
    upload.setRequestHeader("X-Goog-Upload-Command", "upload, finalize");
    upload.upload.onprogress = (event) => onProgress(Math.floor((event.loaded / event.total) * 100));
    upload.onload = () => (upload.status === 200 ? resolve() : failed());
    upload.onerror = failed;
    upload.onabort = failed;
    signal.addEventListener("abort", () => upload.abort());
    upload.send(file);
  });
}

// Google needs a little time to prepare a video after it's uploaded.
export async function waitUntilReady(name: string, signal: AbortSignal) {
  for (let tries = 0; tries < 40; tries++) {
    const { state } = await ask(`/api/upload?name=${encodeURIComponent(name)}`, signal);
    if (state !== "PROCESSING") return; // the server checks whether it can be used
    await new Promise((resolve) => setTimeout(resolve, 3000));
    signal.throwIfAborted();
  }
  throw new Problem("This video is taking too long to get ready. Please try again.");
}
