import { finishJob, findCached, rememberLink, saveToCache } from "./database";
import { downloadVideo, findFacebookVideo } from "./facebook";
import { MAX_VIDEO_BYTES, MAX_VIDEO_MB, MAX_VIDEO_MINUTES } from "./limits";
import { readRecipe, type AiRecipe, type VideoNotes } from "./readRecipe";
import { explain, Stop } from "./server";
import { deleteVideo, sendToGoogle, waitForVideo } from "./videoFile";
import type { VideoLink } from "./videoLink";

// The slow part: getting a recipe from a video. It runs in the background after the phone already has its answer,
// and writes the result to the job, where the phone looks for it.

export async function runJob(job: string, video: { link: VideoLink } | { file: string }, apiKey: string) {
  try {
    const recipe = "file" in video ? await fromUpload(video.file, apiKey)
      : video.link.source === "facebook" ? await fromFacebook(video.link, apiKey)
      : await fromYouTube(video.link, apiKey);
    await finishJob(job, { recipe });
  } catch (error) {
    const { message, canRetry } = explain("Getting the recipe", error);
    // If even this fails, the job counts as failed after a few minutes.
    await finishJob(job, { error: { message, canRetry } }).catch((problem) => console.error(problem));
  }
}

async function fromYouTube(link: VideoLink, apiKey: string) {
  const recipe = mustBeRecipe(await readRecipe({ uri: link.url }, apiKey));
  await keep(() => saveToCache(link, link.id, recipe));
  return recipe;
}

async function fromFacebook(link: VideoLink, apiKey: string) {
  const { videoId, fileUrl, notes } = await findFacebookVideo(link);
  // Now we know which video the link goes to. Someone may have saved it before with a different link.
  if (videoId !== link.id) {
    await keep(() => rememberLink(link, videoId));
    const cached = await findCached({ ...link, id: videoId });
    if (cached) {
      console.log(`Cache: ${link.key} is video ${videoId}, which we already have. Gemini wasn't used.`);
      return cached;
    }
  }
  const file = await sendToGoogle(await downloadVideo(fileUrl), apiKey);
  try {
    const recipe = mustBeRecipe(await readFile(file, apiKey, 60, notes));
    await keep(() => saveToCache(link, videoId, recipe));
    return recipe;
  } finally {
    await deleteVideo(file, apiKey);
  }
}

// Uploads aren't saved for everyone, because we can't tell which video a recording really shows.
async function fromUpload(file: string, apiKey: string) {
  try {
    const recipe = mustBeRecipe(await readFile(file, apiKey, 150));
    await deleteVideo(file, apiKey);
    return recipe;
  } catch (error) {
    // After a temporary problem, keep the file so trying again skips the upload. Google deletes it within 48 hours.
    if (error instanceof Stop && !error.canRetry) await deleteVideo(file, apiKey);
    throw error;
  }
}

async function readFile(name: string, apiKey: string, waitSeconds: number, notes?: VideoNotes) {
  const video = await waitForVideo(name, apiKey, waitSeconds);
  const uploaded = !notes;
  if (video.state !== "ACTIVE") throw new Stop("We couldn't open this video. Please record it again.", false);
  // Check again here, because someone could skip the checks in the app.
  if (uploaded && video.bytes > MAX_VIDEO_BYTES) throw new Stop(`This video is too big. The limit is ${MAX_VIDEO_MB} MB.`, false);
  if (uploaded && video.seconds > MAX_VIDEO_MINUTES * 60) throw new Stop(`This video is too long. The limit is ${MAX_VIDEO_MINUTES} minutes.`, false);
  // Looking closely helps with small text on screen but costs about 3 times more, so only do it for short videos.
  const lookClosely = video.seconds <= MAX_VIDEO_MINUTES * 60;
  return readRecipe({ uri: video.uri, type: video.type, lookClosely }, apiKey, notes);
}

function mustBeRecipe(recipe: AiRecipe) {
  if (!recipe.isRecipe) throw new Stop("We couldn't find a recipe in this video. You can type it in yourself.", false);
  return recipe;
}

// If saving to the cache fails, the person should still get their recipe.
async function keep(save: () => Promise<void>) {
  await save().catch((error) => console.error("Saving to the cache failed:", error));
}
