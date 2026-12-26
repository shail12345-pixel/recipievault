// Small helpers shared by the server code.

export function problem(message: string, status: number) {
  return Response.json({ error: message, canRetry: status === 429 || status >= 500 }, { status });
}

// Only our own pages should use the AI, not other websites.
export function fromOtherSite(request: Request): boolean {
  const from = request.headers.get("sec-fetch-site");
  return Boolean(from && from !== "same-origin");
}

// An error with a message that's fine to show on the phone.
export class Stop extends Error {
  // canRetry is false when the video itself is the problem, so the same one won't work next time either.
  constructor(message: string, readonly canRetry = true) { super(message); }
}

// The real reason goes to the server log. The person using the app gets a simple message.
export function explain(what: string, error: unknown): { message: string; canRetry: boolean; status: number } {
  if (error instanceof Stop) return { message: error.message, canRetry: error.canRetry, status: 422 };
  const { status, body, name, message } = error as { status?: number; body?: string; name?: string; message?: string };
  const reason = `${name} ${status ?? ""} ${body || message}`.replace(/\s+/g, " ").slice(0, 600);
  console.error(`${what} failed:`, reason);
  const say = (text: string, code: number) => ({ message: text, canRetry: true, status: code });
  if (status === 429) return say("Too many videos were read today. Please try again tomorrow.", 429);
  if (status === 401 || status === 403 || reason.includes("API_KEY_INVALID")) return say("The AI key isn't working.", 503);
  if (/timeout|timed out|abort/i.test(reason)) return say("This video took too long. Please try again.", 504);
  return say("We couldn't read this video. Please try again, or type the recipe in yourself.", 502);
}
