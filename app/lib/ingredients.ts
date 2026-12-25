// What the AI sends back for each ingredient.
export type AiIngredient = {
  item: string;
  amount: string;
  unit: string;
  // video: the video says or shows the amount. estimated: the AI suggested it. to_taste: add as much as you like.
  source: "video" | "estimated" | "to_taste";
};

// Recipes keep each ingredient as one line of text. That way recipes saved before this still work,
// and people can edit every ingredient the same way.
export function ingredientLine({ item, amount, unit, source }: AiIngredient): string {
  if (source === "to_taste") return `${item}, to taste`;
  const howMuch = [amount, unit].filter(Boolean).join(" ");
  if (!howMuch) return item;
  return source === "estimated" ? `${howMuch} (estimated) ${item}` : `${howMuch} ${item}`;
}

// Splits "1 tsp (estimated) garam masala", so the guessed part can be shown in a lighter color.
export function splitEstimate(line: string): { estimate: string; rest: string } {
  const match = line.match(/^(.+? \(estimated\)) (.+)$/i);
  return match ? { estimate: match[1], rest: match[2] } : { estimate: "", rest: line };
}
