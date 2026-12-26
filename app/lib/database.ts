import { createClient } from "@supabase/supabase-js";
import type { AiRecipe } from "./readRecipe";
import type { VideoLink } from "./videoLink";

// Everything we save on Supabase goes through here. The tables are in supabase/schema.sql.
// This runs on the server only: the secret key can read and change everything.

export type JobError = { message: string; canRetry: boolean };
type Job = { status: "working" | "done" | "failed"; recipe: AiRecipe | null; error: JobError | null; created_at: string };

const JOB_LIMIT_MS = 6 * 60 * 1000; // Vercel stops our code after 5 minutes, so an older job isn't coming back

export function databaseReady(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

function database() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
}

// Supabase returns errors instead of throwing them, which makes them easy to miss.
function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(`Database: ${error.message}`);
  return data;
}

// Returns the recipe if this video was already done for anyone.
export async function findCached({ source, id, key }: VideoLink): Promise<AiRecipe | null> {
  const known = check(await database().from("video_links").select("video_id").eq("link", key).maybeSingle());
  const ids = [id, known?.video_id].filter(Boolean);
  if (!ids.length) return null;
  const found = check(await database().from("recipe_cache").select("recipe").eq("source", source).in("video_id", ids).limit(1));
  return found?.[0]?.recipe ?? null;
}

export async function rememberLink({ source, key }: VideoLink, videoId: string) {
  check(await database().from("video_links").upsert({ link: key, source, video_id: videoId }));
}

export async function saveToCache({ source, url }: VideoLink, videoId: string, recipe: AiRecipe) {
  check(await database().from("recipe_cache").upsert(
    { source, video_id: videoId, title: recipe.name, recipe, source_url: url },
    { onConflict: "source,video_id" },
  ));
}

type Started = { outcome: "started" | "joined" | "person_limit" | "total_limit"; job?: string };

export async function startJob(link: string, person: string, personLimit: number, totalLimit: number): Promise<Started> {
  return check(await database().rpc("start_recipe_job", {
    p_link: link, p_person: person, p_person_limit: personLimit, p_total_limit: totalLimit,
  }));
}

export async function finishJob(id: string, result: { recipe: AiRecipe } | { error: JobError }) {
  check(await database().from("recipe_jobs").update({ ...result, status: "recipe" in result ? "done" : "failed" }).eq("id", id));
}

export async function getJob(id: string): Promise<Job | null> {
  const job: Job | null = check(await database().from("recipe_jobs").select("status, recipe, error, created_at").eq("id", id).maybeSingle());
  if (job?.status === "working" && Date.now() - Date.parse(job.created_at) > JOB_LIMIT_MS) {
    return { ...job, status: "failed", error: { message: "This video took too long. Please try again.", canRetry: true } };
  }
  return job;
}

export async function usedToday(person: string): Promise<{ person: number; total: number }> {
  const day = new Date().toISOString().slice(0, 10);
  const rows = check(await database().from("ai_usage").select("person, used").eq("day", day).in("person", [person, "everyone"]));
  const used = (who: string) => rows?.find((row) => row.person === who)?.used ?? 0;
  return { person: used(person), total: used("everyone") };
}
