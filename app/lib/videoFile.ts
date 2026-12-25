import { GoogleGenAI } from "@google/genai";

// Uploaded videos go straight from the phone to Google, because Vercel only accepts about 4.5 MB.
// The server just asks Google for a one-time upload link, so the AI key never reaches the phone.

const GOOGLE = process.env.GOOGLE_GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";

// We pick the file's name ourselves. It's long and random, so nobody can guess someone else's video.
export function isOurFile(name: unknown): name is string {
  return typeof name === "string" && /^files\/rv-[a-f0-9]{32}$/.test(name);
}

export async function createUploadLink(size: number, type: string, origin: string, apiKey: string) {
  const name = `files/rv-${crypto.randomUUID().replaceAll("-", "")}`;
  const response = await fetch(`${GOOGLE}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(size),
      "X-Goog-Upload-Header-Content-Type": type,
      "Content-Type": "application/json",
      Origin: origin, // tells Google which website will send the video
    },
    body: JSON.stringify({ file: { name, display_name: "Recipe video" } }),
    signal: AbortSignal.timeout(20_000),
  });
  const uploadUrl = response.headers.get("x-goog-upload-url");
  if (!response.ok || !uploadUrl) {
    throw Object.assign(new Error("No upload link"), { status: response.status, body: await response.text() });
  }
  return { name, uploadUrl };
}

export async function getVideo(name: string, apiKey: string) {
  const file = await new GoogleGenAI({ apiKey }).files.get({ name });
  return {
    state: String(file.state), // PROCESSING, ACTIVE (ready) or FAILED
    uri: file.uri || "",
    type: file.mimeType || "",
    bytes: Number(file.sizeBytes) || 0,
    seconds: parseFloat(String(file.videoMetadata?.videoDuration)) || 0,
  };
}

export async function deleteVideo(name: string, apiKey: string) {
  try {
    await new GoogleGenAI({ apiKey }).files.delete({ name });
  } catch {
    // Not a problem: Google deletes uploaded files by itself after 48 hours.
  }
}
