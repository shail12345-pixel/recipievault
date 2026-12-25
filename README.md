# RecipeVault

RecipeVault saves the recipe videos you find on Instagram, YouTube, TikTok and Facebook, so you can find them again when you want to cook.

I started it as a way for my mom to save recipes. It's made for older parents, aunties and uncles who aren't very comfortable with tech, so the text is large, the buttons are big and saving a recipe takes a few taps.

**Try it:** [recipievault.vercel.app](https://recipievault.vercel.app)

## What it does

- Saves a video from its link and works out which app it came from
- Lets you add ingredients, steps and notes later
- Can read the recipe from a YouTube video with AI, for you to check before saving
- Searches by name, ingredient, note or app
- Keeps favorites in their own list
- Shows how to find "Copy link" in each app
- Can be added to an iPhone or Android home screen
- On Android, once it's installed, you can share a video straight to it
- Copies all your recipes as text, to back them up or move them to another browser

## Where recipes are stored

Recipes are saved in your browser with `localStorage`. There are no accounts and no database, so recipes don't sync between devices. Clearing the browser's data deletes them.

On iPhone, Safari and the home screen app keep separate lists. To bring recipes across, tap **?**, then **Move my recipes**.

RecipeVault saves the link to a video, not the video itself. If the original post is deleted, the link stops working.

## Built with

- [Next.js 15](https://nextjs.org) and React 19
- TypeScript
- Plain CSS
- [Lucide](https://lucide.dev) icons
- Vercel for hosting

## Run it on your computer

You need [Node.js](https://nodejs.org) (the current LTS version).

```bash
git clone https://github.com/shail12345-pixel/recipievault.git
cd recipievault
npm install
npm run dev
```

Then open http://localhost:3000.

Reading recipes with AI needs a [Gemini API key](https://aistudio.google.com/apikey). Copy `.env.example` to `.env.local` and put the key in it. Everything else works without one. When someone uses this feature, the video's link is sent to Google.

To check the code before pushing:

```bash
npm run lint
npm run build
```

## Where things are

| File | What's in it |
| --- | --- |
| `app/RecipeVault.tsx` | The whole app: list, search, recipe page and pop-up sheets |
| `app/globals.css` | All the styles |
| `app/api/recipe/route.ts` | The server code that gets a recipe from a video |
| `app/lib/readRecipe.ts` | Asks the AI. The only file that talks to it |
| `app/lib/youtube.ts` | Checks YouTube links |
| `app/moveRecipes.ts` | Turns recipes into text and back, for moving them |
| `app/oldSamples.ts` | Sample recipes from the first version, used to clean up old data |
| `app/manifest.ts` | Home screen and Android sharing settings |
| `app/layout.tsx` | Page title, icons and phone settings |
