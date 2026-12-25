import { MAX_VIDEO_BYTES, MAX_VIDEO_MB, tooMany } from "../../lib/limits";
import { aiProblem, fromOtherSite, problem } from "../../lib/server";
import { createUploadLink, getVideo, isOurFile } from "../../lib/videoFile";

const VIDEO_TYPES = ["video/mp4", "video/mov", "video/webm", "video/3gpp"];

// Step 1: the phone says how big the video is and gets a link to upload it to.
export async function POST(request: Request) {
  if (fromOtherSite(request)) return problem("Not allowed.", 403);
  const body = await request.json().catch(() => null);
  const { size, type } = body || {};
  if (!Number.isInteger(size) || size <= 0 || !VIDEO_TYPES.includes(type)) return problem("Please choose a video.", 400);
  if (size > MAX_VIDEO_BYTES) return problem(`This video is too big. The limit is ${MAX_VIDEO_MB} MB.`, 413);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return problem("This isn't set up yet.", 503);
  if (tooMany(request, "upload")) return problem("That's a lot of videos. Please try again in an hour.", 429);

  try {
    return Response.json(await createUploadLink(size, type, new URL(request.headers.get("origin") || request.url).origin, apiKey));
  } catch (error) {
    return aiProblem("Starting the upload", error);
  }
}

// Step 2: Google needs a moment to prepare the video, so the phone asks if it's ready.
export async function GET(request: Request) {
  if (fromOtherSite(request)) return problem("Not allowed.", 403);
  const name = new URL(request.url).searchParams.get("name");
  if (!isOurFile(name)) return problem("We couldn't find that video.", 400);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return problem("This isn't set up yet.", 503);
  try {
    return Response.json({ state: (await getVideo(name, apiKey)).state });
  } catch (error) {
    return aiProblem("Checking the video", error);
  }
}
