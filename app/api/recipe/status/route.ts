import { databaseReady, getJob } from "../../../lib/database";
import { explain, fromOtherSite, problem } from "../../../lib/server";

// The phone asks this every few seconds while its recipe is being made.
export async function GET(request: Request) {
  if (fromOtherSite(request)) return problem("Not allowed.", 403);
  const id = new URL(request.url).searchParams.get("job") || "";
  if (!/^[0-9a-f-]{36}$/.test(id) || !databaseReady()) return problem("We couldn't find that recipe.", 400);
  try {
    const job = await getJob(id);
    if (!job) return Response.json({ failed: { message: "We lost track of this one. Please try again.", canRetry: true } });
    if (job.status === "failed") return Response.json({ failed: job.error });
    return Response.json(job.status === "done" ? { recipe: job.recipe } : { working: true });
  } catch (error) {
    const { message, status } = explain("Checking the recipe", error);
    return problem(message, status);
  }
}
