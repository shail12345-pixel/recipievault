import { readRecipeFromYouTube } from "../../lib/readRecipe";
import { cleanYouTubeUrl } from "../../lib/youtube";

// This code runs on the server, never in the browser. That keeps the AI key secret.

export const maxDuration = 60; // seconds; watching a video takes a while

function problem(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  // Only our own pages should use this, not other websites.
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return problem("Not allowed.", 403);

  const body = await request.json().catch(() => null);
  const videoUrl = typeof body?.url === "string" ? cleanYouTubeUrl(body.url) : "";
  if (!videoUrl) return problem("This only works with YouTube videos for now.", 400);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return problem("This isn't set up yet.", 503);

  try {
    const recipe = await readRecipeFromYouTube(videoUrl, apiKey);
    if (!recipe.isRecipe) return problem("We couldn't find a recipe in this video. You can type it in yourself.", 422);
    return Response.json(recipe);
  } catch (error) {
    // The real reason goes to the server log. The person using the app gets a simple message.
    const { status, body, name, message } = error as { status?: number; body?: string; name?: string; message?: string };
    const reason = `${name} ${status ?? ""} ${body || message}`.replace(/\s+/g, " ").slice(0, 600);
    console.error("Reading the recipe failed:", reason);
    if (status === 429) return problem("Too many videos were read today. Please try again tomorrow.", 429);
    if (status === 401 || status === 403 || reason.includes("API_KEY_INVALID")) return problem("The AI key isn't working.", 503);
    if (/timeout|timed out|abort/i.test(reason)) return problem("This video took too long to read. Please try a shorter one.", 504);
    return problem("We couldn't read this video. Please try again, or type the recipe in yourself.", 502);
  }
}
