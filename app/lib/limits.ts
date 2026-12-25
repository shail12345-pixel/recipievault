// Limits for the AI features, so strangers can't use up the Gemini key.

export const MAX_VIDEO_MB = 200;
export const MAX_VIDEO_MINUTES = 5;
export const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;

const PER_HOUR = 15;
const HOUR = 60 * 60 * 1000;
const recent = new Map<string, number[]>();

// True if this person has done this too many times in the last hour.
// Vercel can run several copies of the server and each one counts separately, so this slows people down
// but isn't a perfect wall. The firewall rule described in the README covers the rest.
export function tooMany(request: Request, action: string): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const key = `${action} ${request.headers.get("x-real-ip") || "unknown"}`;
  const times = (recent.get(key) || []).filter((time) => now - time < HOUR);
  if (times.length >= PER_HOUR) return true;
  recent.set(key, [...times, now]);
  return false;
}
