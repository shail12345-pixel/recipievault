import { after } from "next/server";
import { databaseReady, findCached, startJob } from "../../lib/database";
import { LIMIT_MESSAGES, personToday, RECIPES_PER_PERSON, recipesPerDay, tooFast } from "../../lib/limits";
import { runJob } from "../../lib/makeRecipe";
import { explain, fromOtherSite, problem } from "../../lib/server";
import { isOurFile } from "../../lib/videoFile";
import { readVideoLink } from "../../lib/videoLink";

// This code runs on the server, never in the browser. That keeps the keys secret.

export const maxDuration = 300; // seconds, the most Vercel's free plan allows

// Send { url } for a YouTube or Facebook video, or { file } for a video uploaded through /api/upload.
// Answers { recipe } right away if we already have it. Otherwise it answers { job } and keeps working,
// and the phone asks /api/recipe/status how that job is going.
export async function POST(request: Request) {
  if (fromOtherSite(request)) return problem("Not allowed.", 403);
  if (tooFast(request, "recipe")) return problem("That was a lot at once. Wait a minute, then try again.", 429);

  const body = await request.json().catch(() => null);
  const file: string = isOurFile(body?.file) ? body.file : "";
  const link = typeof body?.url === "string" ? readVideoLink(body.url) : null;
  if (!file && !link) return problem("We can't open this link. Upload a recording of the video instead.", 400);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !databaseReady()) return problem("AI recipes aren't set up yet.", 503);

  try {
    if (link) {
      const recipe = await findCached(link);
      if (recipe) {
        console.log(`Cache: found ${link.key}. Apify and Gemini weren't used.`);
        return Response.json({ recipe });
      }
      if (link.source === "facebook" && !process.env.APIFY_TOKEN) return problem("Facebook links aren't set up yet.", 503);
    }

    const { outcome, job } = await startJob(link?.key || file, personToday(request), RECIPES_PER_PERSON, recipesPerDay());
    if (outcome === "person_limit" || outcome === "total_limit") return problem(LIMIT_MESSAGES[outcome], 429);
    if (!job) throw new Error("No job came back");
    if (outcome === "started") after(() => runJob(job, link ? { link } : { file }, apiKey));
    return Response.json({ job }, { status: 202 });
  } catch (error) {
    const { message, status } = explain("Starting the recipe", error);
    return problem(message, status);
  }
}
