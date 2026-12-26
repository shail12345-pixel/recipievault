import { databaseReady } from "../../lib/database";
import { limitReached, MAX_VIDEO_BYTES, MAX_VIDEO_MB, tooFast } from "../../lib/limits";
import { explain, fromOtherSite, problem } from "../../lib/server";
import { createUploadLink } from "../../lib/videoFile";

const VIDEO_TYPES = ["video/mp4", "video/mov", "video/webm", "video/3gpp"];

// The phone says how big the video is and gets a link to upload it straight to Google.
export async function POST(request: Request) {
  if (fromOtherSite(request)) return problem("Not allowed.", 403);
  if (tooFast(request, "upload")) return problem("That was a lot at once. Wait a minute, then try again.", 429);
  const body = await request.json().catch(() => null);
  const { size, type } = body || {};
  if (!Number.isInteger(size) || size <= 0 || !VIDEO_TYPES.includes(type)) return problem("Please choose a video.", 400);
  if (size > MAX_VIDEO_BYTES) return problem(`This video is too big. The limit is ${MAX_VIDEO_MB} MB.`, 413);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !databaseReady()) return problem("AI recipes aren't set up yet.", 503);

  try {
    const limit = await limitReached(request);
    if (limit) return problem(limit, 429);
    return Response.json(await createUploadLink(size, type, apiKey, new URL(request.headers.get("origin") || request.url).origin));
  } catch (error) {
    const { message, status } = explain("Starting the upload", error);
    return problem(message, status);
  }
}
