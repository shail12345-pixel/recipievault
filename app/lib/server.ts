// Small helpers shared by the server routes.

export function problem(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

// Only our own pages should use the AI, not other websites.
export function fromOtherSite(request: Request): boolean {
  const from = request.headers.get("sec-fetch-site");
  return Boolean(from && from !== "same-origin");
}

// The real reason goes to the server log. The person using the app gets a simple message.
export function aiProblem(what: string, error: unknown) {
  const { status, body, name, message } = error as { status?: number; body?: string; name?: string; message?: string };
  const reason = `${name} ${status ?? ""} ${body || message}`.replace(/\s+/g, " ").slice(0, 600);
  console.error(`${what} failed:`, reason);
  if (status === 429) return problem("Too many videos were read today. Please try again tomorrow.", 429);
  if (status === 401 || status === 403 || reason.includes("API_KEY_INVALID")) return problem("The AI key isn't working.", 503);
  if (/timeout|timed out|abort/i.test(reason)) return problem("This video took too long to read. Please try a shorter one.", 504);
  return problem("We couldn't read this video. Please try again, or type the recipe in yourself.", 502);
}
