import { ingredientLine } from "./ingredients";
import type { AiRecipe } from "./readRecipe";
import { MAX_VIDEO_BYTES, MAX_VIDEO_MB } from "./videoLimits";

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
    throw new Problem(result.error || "Something went wrong. Please try again.", result.canRetry ?? true);
  }
  return result;
}

// Where a recipe from the AI is up to. It's saved with the recipe, so it survives closing the app.
export type AiProgress = {
  waiting?: boolean;
  startedAt?: number;
  job?: string; // the server's number for this job
  file?: string; // the uploaded video, if there is one. Without it, we use the recipe's link
  draft?: Draft; // finished, and ready to be checked
  error?: string;
  canRetry?: boolean;
};

function toDraft(recipe: AiRecipe): Draft {
  return { name: recipe.name, ingredients: recipe.ingredients.map(ingredientLine), steps: recipe.steps };
}

const GIVE_UP_MS = 7 * 60 * 1000;

// Asks the server once and returns what changed. If the same video is asked for twice, the server
// joins it to the job that's already running, so it's safe to ask again after losing the connection.
export async function checkProgress(progress: AiProgress, url: string): Promise<AiProgress> {
  const { job, file, startedAt = 0 } = progress;
  const signal = AbortSignal.timeout(30_000);
  try {
    const result = job
      ? await ask(`/api/recipe/status?job=${job}`, signal)
      : await ask("/api/recipe", signal, file ? { file } : { url });
    if (result.recipe) return { draft: toDraft(result.recipe) };
    if (result.failed) return { file, error: result.failed.message, canRetry: result.failed.canRetry };
    return job ? progress : { ...progress, job: result.job };
  } catch (error) {
    // The recipe is still being made on the server, so one failed check isn't a reason to stop.
    const keepTrying = (job || !(error instanceof Problem)) && Date.now() - startedAt < GIVE_UP_MS;
    if (keepTrying) return progress;
    return {
      file,
      error: error instanceof Problem ? error.message : "No answer. Check your internet and try again.",
      canRetry: error instanceof Problem ? error.canRetry : true,
    };
  }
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
