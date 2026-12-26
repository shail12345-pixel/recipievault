# RecipeVault

RecipeVault saves the recipe videos you find on Instagram, YouTube, TikTok and Facebook, so you can find them again when you want to cook.

I started it as a way for my mom to save recipes. It's made for older parents, aunties and uncles who aren't very comfortable with tech, so the text is large, the buttons are big and saving a recipe takes a few taps.

**Try it:** [recipievault.vercel.app](https://recipievault.vercel.app)

## What it does

- Saves a video from its link and works out which app it came from
- Lets you add ingredients, steps and notes later
- Writes the recipe from a YouTube or Facebook link with AI, for you to check before saving. For Instagram and TikTok, or if a link doesn't work, you upload a screen recording
- Marks ingredient amounts as "(estimated)" when the video didn't give them
- Searches by name, ingredient, note or app
- Keeps favorites in their own list
- Shows how to find "Copy link" in each app
- Can be added to an iPhone or Android home screen
- On Android, once it's installed, you can share a video straight to it
- Copies all your recipes as text, to back them up or move them to another browser

## Where recipes are stored

Recipes are saved in your browser with `localStorage`. There are no accounts, so recipes don't sync between devices. Clearing the browser's data deletes them.

On iPhone, Safari and the home screen app keep separate lists. To bring recipes across, tap **?**, then **Move my recipes**.

RecipeVault saves the link to a video, not the video itself. If the original post is deleted, the link stops working.

There is one shared database, on Supabase. It keeps the recipes the AI wrote, with each video's title and link, so the same video is only processed once for everyone. It doesn't know who saved what. To count daily use, it keeps a scrambled version of each person's IP address for a week.

## Built with

- [Next.js 15](https://nextjs.org) and React 19
- TypeScript
- Plain CSS
- [Lucide](https://lucide.dev) icons
- Gemini to read videos, Apify to open Facebook videos, and Supabase for the shared database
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

Saving links works without any setup. The AI needs a few keys:

1. Make a free [Supabase](https://supabase.com) project, open its **SQL Editor**, paste in everything from `supabase/schema.sql` and run it.
2. Get a [Gemini API key](https://aistudio.google.com/apikey) and an [Apify](https://apify.com) token.
3. Copy `.env.example` to `.env.local` and fill it in. On Vercel, add the same names under Environment Variables.

### How a link becomes a recipe

1. The server works out which video the link goes to. If the database already has its recipe, that's the answer, for free.
2. If not, it checks the daily limits, starts a job and answers the phone right away. The phone asks how the job is going every 3 seconds, so you can leave and come back.
3. For Facebook, Apify finds the video file. The server downloads it, sends it to Google and deletes it there once the recipe is written. YouTube links go straight to Gemini.
4. The recipe is saved in the database for the next person, and shown to you to check.

Uploaded recordings go straight from the browser to Google, because Vercel only accepts about 4.5 MB. Google deletes them within 48 hours. They aren't shared through the database.

### Limits

- 10 AI recipes a day for each person, and `MAX_AI_RECIPES_PER_DAY` for everyone together (100 if you don't set it). Days start at midnight UTC. Recipes that are already in the database don't count.
- Uploads can be up to 200 MB and 5 minutes. The AI watches at most the first 20 minutes of a link.
- 12 requests a minute for each person. That count isn't exact, so also add a Vercel firewall rule: if the request path equals `/api/recipe`, rate limit to 20 requests a minute for each IP address.

If the AI got a video wrong, delete its row from `recipe_cache` in Supabase, and it will be read again next time.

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
| `app/api/recipe/route.ts` | Starts getting a recipe, or returns one we already have |
| `app/api/recipe/status/route.ts` | Tells the phone how its recipe is going |
| `app/api/upload/route.ts` | Creates upload links for videos |
| `app/lib/makeRecipe.ts` | The background job, from link to recipe |
| `app/lib/facebook.ts` | Finds and downloads Facebook videos through Apify |
| `app/lib/readRecipe.ts` | The AI's instructions, and the only file that asks it for a recipe |
| `app/lib/videoFile.ts` | Handles video files on Google's side |
| `app/lib/database.ts` | Everything that's saved on Supabase |
| `app/lib/limits.ts` | Daily limits and rate limiting |
| `app/lib/videoLimits.ts` | Size and length limits for uploads |
| `app/lib/videoLink.ts` | Works out which video a link goes to |
| `app/lib/getRecipe.ts` | The browser's side: asks for the recipe and uploads videos |
| `app/lib/ingredients.ts` | Turns ingredients into text and finds estimated amounts |
| `app/lib/server.ts` | Helpers shared by the server code |
| `supabase/schema.sql` | The database tables and the daily limit check |
| `app/moveRecipes.ts` | Turns recipes into text and back, for moving them |
| `app/oldSamples.ts` | Sample recipes from the first version, used to clean up old data |
| `app/manifest.ts` | Home screen and Android sharing settings |
| `app/layout.tsx` | Page title, icons and phone settings |
