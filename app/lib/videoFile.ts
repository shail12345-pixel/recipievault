import { GoogleGenAI } from "@google/genai";

// Uploaded videos go straight from the phone to Google, because Vercel only accepts about 4.5 MB.
// The server just asks Google for a one-time upload link, so the AI key never reaches the phone.

const GOOGLE = process.env.GOOGLE_GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";

// We pick the file's name ourselves. It's long and random, so nobody can guess someone else's video.
export function isOurFile(name: unknown): name is string {
  return typeof name === "string" && /^files\/rv-[a-f0-9]{32}$/.test(name);
}

export async function createUploadLink(size: number, type: string, apiKey: string, origin?: string) {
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
      ...(origin && { Origin: origin }), // tells Google which website will send the video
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

// Sends a video we have on the server to Google. Returns the name Google knows it by.
export async function sendToGoogle(video: Blob, apiKey: string): Promise<string> {
  const { name, uploadUrl } = await createUploadLink(video.size, "video/mp4", apiKey);
  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: video,
    signal: AbortSignal.timeout(40_000),
  });
  if (!response.ok) throw Object.assign(new Error("Google didn't accept the video"), { status: response.status });
  return name;
}

// Google needs a little time to prepare a video before the AI can watch it.
export async function waitForVideo(name: string, apiKey: string, seconds: number) {
  const stopAt = Date.now() + seconds * 1000;
  for (;;) {
    const video = await getVideo(name, apiKey);
    if (video.state !== "PROCESSING") return video;
    if (Date.now() > stopAt) throw new Error("timeout: Google is still preparing the video");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

async function getVideo(name: string, apiKey: string) {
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
