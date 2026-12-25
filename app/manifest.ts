import type { MetadataRoute } from "next";

// Makes RecipeVault installable ("Add to Home Screen").
// share_target lets Android phones show RecipeVault in the Share menu of other apps.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RecipeVault",
    short_name: "RecipeVault",
    description: "Save the recipe videos you find online.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f5f1",
    theme_color: "#f3f5f1",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    share_target: {
      action: "/",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  } as MetadataRoute.Manifest;
}
