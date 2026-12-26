import { createHmac } from "node:crypto";
import { usedToday } from "./database";

// Limits for the AI features, so nobody can use up the keys or run up a bill.

export { MAX_VIDEO_BYTES, MAX_VIDEO_MB, MAX_VIDEO_MINUTES } from "./videoLimits";

export const RECIPES_PER_PERSON = 10; // each day

// The most AI recipes for everyone together each day. Set it in Vercel. 0 turns the AI off.
export function recipesPerDay(): number {
  const typed = process.env.MAX_AI_RECIPES_PER_DAY?.trim();
  return typed && Number(typed) >= 0 ? Math.floor(Number(typed)) : 100;
}

export const LIMIT_MESSAGES = {
  person_limit: `You've used your ${RECIPES_PER_PERSON} AI recipes for today. Your link is saved. Try again tomorrow.`,
  total_limit: "RecipeVault has made all its AI recipes for today. Your link is saved. Try again tomorrow.",
};

function address(request: Request): string {
  const ip = request.headers.get("x-real-ip") || "unknown"; // Vercel fills this in, so it can't be faked
  // Newer addresses (IPv6) change often on the same phone, but the first four parts stay the same.
  return ip.includes(":") && !ip.includes(".") ? ip.split(":").slice(0, 4).join(":") : ip;
}

// A scrambled version of the person's IP address and today's date. We can count with it,
// but can't turn it back into the address, and tomorrow it's completely different.
export function personToday(request: Request): string {
  const today = new Date().toISOString().slice(0, 10);
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY || "").update(`${address(request)} ${today}`).digest("hex");
}

// Checked before an upload, so nobody uploads a big video just to hear they've reached the limit.
export async function limitReached(request: Request): Promise<string> {
  const used = await usedToday(personToday(request));
  if (used.total >= recipesPerDay()) return LIMIT_MESSAGES.total_limit;
  return used.person >= RECIPES_PER_PERSON ? LIMIT_MESSAGES.person_limit : "";
}

const PER_MINUTE = 12;
const recent = new Map<string, number[]>();

// True if this person is sending requests too fast. Vercel can run several copies of the server and each one
// counts separately, so this only slows people down. The daily limits are counted in the database, so those are exact.
export function tooFast(request: Request, action: string): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const key = `${action} ${address(request)}`;
  const times = (recent.get(key) || []).filter((time) => now - time < 60_000);
  if (times.length >= PER_MINUTE) return true;
  recent.set(key, [...times, now]);
  return false;
}
