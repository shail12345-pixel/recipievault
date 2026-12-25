# RecipeVault

RecipeVault saves the recipe videos you find on Instagram, YouTube, TikTok and Facebook, so you can find them again when you want to cook.

I started it as a way for my mom to save recipes. It's made for older parents, aunties and uncles who aren't very comfortable with tech, so the text is large, the buttons are big and saving a recipe takes a few taps.

**Try it:** [recipievault.vercel.app](https://recipievault.vercel.app)

## What it does

- Saves a video from its link and works out which app it came from
- Lets you add ingredients, steps and notes later
- Can read the recipe from a video with AI, for you to check before saving. YouTube works from the link. For Facebook, Instagram and TikTok, you upload a screen recording
- Marks ingredient amounts as "(estimated)" when the video didn't give them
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

Reading recipes with AI needs a [Gemini API key](https://aistudio.google.com/apikey). Copy `.env.example` to `.env.local` and put the key in it. Everything else works without one. When someone uses this feature, the YouTube link or the uploaded recording is sent to Google. Uploads go straight from the browser to Google, because Vercel only accepts about 4.5 MB. They're deleted once the recipe is read, or by Google within 48 hours.

To stop strangers from using up the key, uploads are limited to 200 MB and 5 minutes, and each person gets about 15 videos an hour. The server's count isn't exact, so also add a Vercel firewall rule: if the request path equals `/api/recipe`, rate limit to 10 requests every 10 minutes for each IP address.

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
| `app/api/upload/route.ts` | Creates upload links for videos and checks when they're ready |
| `app/lib/readRecipe.ts` | The AI's instructions, and the only file that asks it for a recipe |
| `app/lib/videoFile.ts` | Handles uploaded videos on Google's side |
| `app/lib/getRecipe.ts` | The browser's side: uploads the video and asks for the recipe |
| `app/lib/ingredients.ts` | Turns ingredients into text and finds estimated amounts |
| `app/lib/limits.ts` | Size and hourly limits |
| `app/lib/server.ts` | Helpers shared by the server routes |
| `app/lib/youtube.ts` | Checks YouTube links |
| `app/moveRecipes.ts` | Turns recipes into text and back, for moving them |
| `app/oldSamples.ts` | Sample recipes from the first version, used to clean up old data |
| `app/manifest.ts` | Home screen and Android sharing settings |
| `app/layout.tsx` | Page title, icons and phone settings |
