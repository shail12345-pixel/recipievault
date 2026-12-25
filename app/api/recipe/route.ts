import { MAX_VIDEO_BYTES, MAX_VIDEO_MB, MAX_VIDEO_MINUTES, tooMany } from "../../lib/limits";
import { readRecipe, type VideoForAi } from "../../lib/readRecipe";
import { aiProblem, fromOtherSite, problem } from "../../lib/server";
import { deleteVideo, getVideo, isOurFile } from "../../lib/videoFile";
import { cleanYouTubeUrl } from "../../lib/youtube";

// This code runs on the server, never in the browser. That keeps the AI key secret.

export const maxDuration = 60; // seconds; watching a video takes a while

// Send { url } for a YouTube video, or { file } for a video uploaded through /api/upload.
export async function POST(request: Request) {
  if (fromOtherSite(request)) return problem("Not allowed.", 403);

  const body = await request.json().catch(() => null);
  const file: string = isOurFile(body?.file) ? body.file : "";
  const youTubeUrl = typeof body?.url === "string" ? cleanYouTubeUrl(body.url) : "";
  if (!file && !youTubeUrl) return problem("We can't open this link. Upload a recording of the video instead.", 400);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return problem("This isn't set up yet.", 503);
  if (tooMany(request, "read")) return problem("That's a lot of videos. Please try again in an hour.", 429);

  try {
    let video: VideoForAi = { uri: youTubeUrl };
    if (file) {
      const uploaded = await getVideo(file, apiKey);
      // Check again here, because someone could skip the checks in the app.
      const tooBig = uploaded.bytes > MAX_VIDEO_BYTES;
      const tooLong = uploaded.seconds > MAX_VIDEO_MINUTES * 60;
      if (tooBig || tooLong || uploaded.state !== "ACTIVE") {
        await deleteVideo(file, apiKey);
        if (tooBig) return problem(`This video is too big. The limit is ${MAX_VIDEO_MB} MB.`, 413);
        if (tooLong) return problem(`This video is too long. The limit is ${MAX_VIDEO_MINUTES} minutes.`, 413);
        return problem("We couldn't open this video. Please record it again.", 422);
      }
      video = { uri: uploaded.uri, type: uploaded.type };
    }

    const recipe = await readRecipe(video, apiKey);
    if (file) await deleteVideo(file, apiKey);
    if (!recipe.isRecipe) return problem("We couldn't find a recipe in this video. You can type it in yourself.", 422);
    return Response.json(recipe);
  } catch (error) {
    return aiProblem("Reading the recipe", error);
  }
}
