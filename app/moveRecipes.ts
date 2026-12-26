import type { Recipe } from "./RecipeVault";

// Recipes only live in one browser. These two functions turn them into text and back,
// so someone can copy them from Safari and paste them into the home screen app.

export function recipesToText(recipes: Recipe[]): string {
  return "My RecipeVault recipes. Copy all of this text to move them.\n\n" +
    JSON.stringify({ app: "recipevault", recipes });
}

// Returns null if the text isn't a RecipeVault copy.
export function recipesFromText(text: string): Recipe[] | null {
  try {
    const data = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    if (data.app !== "recipevault" || !Array.isArray(data.recipes)) return null;
    // ai is about work in progress on the old phone or browser, so it isn't moved.
    return data.recipes.filter(isRecipe).map((recipe: Recipe) => ({ ...recipe, ai: undefined }));
  } catch {
    return null;
  }
}

// Check every field, so damaged text can't break the app.
function isRecipe(r: Recipe | null): r is Recipe {
  const isTextList = (list: unknown) => Array.isArray(list) && list.every((item) => typeof item === "string");
  return (
    !!r &&
    typeof r.id === "string" &&
    typeof r.name === "string" &&
    typeof r.sourceUrl === "string" &&
    ["Instagram", "YouTube", "TikTok", "Facebook", "Website", "My kitchen"].includes(r.source) &&
    typeof r.notes === "string" &&
    typeof r.favorite === "boolean" &&
    typeof r.createdAt === "number" &&
    isTextList(r.ingredients) &&
    isTextList(r.steps)
  );
}
