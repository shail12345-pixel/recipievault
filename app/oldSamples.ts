// The four sample recipes from the first version of the app. They are never shown.
// We only compare against them, so untouched samples get removed and edited ones are kept.
type OldSample = { name: string; sourceUrl: string; notes: string; ingredients: string[]; steps: string[] };

const OLD_SAMPLES: Record<string, OldSample> = {
  r1: {
    name: "Lemony orzo with crispy chickpeas",
    sourceUrl: "",
    notes: "Add extra lemon right before serving.",
    ingredients: [
      "1 cup orzo",
      "1 can chickpeas, drained",
      "1 lemon, zested and juiced",
      "2 tbsp olive oil",
      "½ cup crumbled feta",
      "Fresh dill",
      "Salt and black pepper",
    ],
    steps: [
      "Pat the chickpeas dry, then crisp them in olive oil with salt and pepper.",
      "Boil the orzo in salted water until just tender. Save a little pasta water.",
      "Toss the orzo with lemon zest, lemon juice, olive oil and a splash of pasta water.",
      "Fold in feta and dill. Finish with the crispy chickpeas.",
    ],
  },
  r2: {
    name: "Brown butter chocolate cookies",
    sourceUrl: "",
    notes: "A little flaky salt on top is worth it.",
    ingredients: [
      "½ cup unsalted butter",
      "¾ cup brown sugar",
      "1 egg",
      "1 tsp vanilla",
      "1¼ cups flour",
      "½ tsp baking soda",
      "¾ cup dark chocolate chunks",
    ],
    steps: [
      "Brown the butter in a small pan, then cool for 10 minutes.",
      "Whisk with brown sugar, egg and vanilla.",
      "Fold in flour and baking soda, then the chocolate.",
      "Chill briefly and bake at 350°F until the edges are golden.",
    ],
  },
  r3: {
    name: "Green goddess breakfast toast",
    sourceUrl: "",
    notes: "Good with parsley, chives or whatever herbs are around.",
    ingredients: [
      "1 thick slice sourdough",
      "½ avocado",
      "2 tbsp Greek yogurt",
      "A handful of herbs",
      "½ lemon",
      "1 egg",
      "Chili flakes",
    ],
    steps: [
      "Toast the sourdough until crisp.",
      "Mash avocado with yogurt, lemon and chopped herbs.",
      "Cook the egg how you like it.",
      "Spread the green mixture over toast and add the egg and chili flakes.",
    ],
  },
  r4: {
    name: "Tomato, peach & burrata salad",
    sourceUrl: "",
    notes: "Best when the peaches are really ripe.",
    ingredients: [
      "2 ripe peaches",
      "2 heirloom tomatoes",
      "1 ball burrata",
      "Basil leaves",
      "2 tbsp olive oil",
      "1 tbsp balsamic vinegar",
      "Flaky salt",
    ],
    steps: [
      "Slice the peaches and tomatoes.",
      "Arrange on a plate with torn burrata and basil.",
      "Drizzle with olive oil and balsamic.",
      "Season with flaky salt and black pepper.",
    ],
  },
};

export function isUntouchedSample(recipe: Record<string, unknown>): boolean {
  const sample = OLD_SAMPLES[String(recipe.id)];
  if (!sample) return false;
  return (
    recipe.name === sample.name &&
    recipe.sourceUrl === sample.sourceUrl &&
    recipe.notes === sample.notes &&
    JSON.stringify(recipe.ingredients) === JSON.stringify(sample.ingredients) &&
    JSON.stringify(recipe.steps) === JSON.stringify(sample.steps)
  );
}
