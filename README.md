# RecipeVault

A Next.js starter for a personal recipe collection. Built for local development in VS Code and deployment on Vercel.

## What works in this first version

- Responsive cookbook interface
- Starter recipes with editorial food photography
- Search by recipe name, category, or ingredient
- Category filters and favorites
- Add, edit, and delete recipes
- Store ingredients, method, time, servings, notes, and original social post URL
- Browser-local persistence using `localStorage`

## What is not connected yet

- User accounts
- Cloud database / cross-device sync
- Automatic extraction from TikTok, Instagram, or YouTube
- Grocery list

The social-post URL is stored as a source reference. Pasting a link does not yet extract video content. That needs a server-side API and a supported content/transcription pipeline.

## Run it in VS Code

1. Install Node.js (the current LTS release).
2. Extract this ZIP and open the `recipevault` folder in VS Code.
3. Open **Terminal → New Terminal**.
4. Run:

```bash
npm install
npm run dev
```

5. Open http://localhost:3000

## Deploy to Vercel

1. Create a GitHub repository and push this folder.
2. Sign in to Vercel and choose **Add New → Project**.
3. Import the GitHub repository.
4. Keep the detected Next.js settings and click **Deploy**.

No environment variables are required for this local-storage prototype.

## Next engineering steps

1. Add Supabase Auth and Postgres so recipes belong to signed-in users.
2. Move recipe storage from `localStorage` to Supabase.
3. Add a server-side import endpoint. Do not put private API keys in browser code.
4. Build a recipe extraction pipeline that handles permitted public content, captions, transcripts, and user-provided text.
5. Add a review step so the user can correct ingredients and measurements before saving.

## Project structure

```text
recipevault/
  app/
    globals.css
    layout.tsx
    page.tsx
  public/
  eslint.config.mjs
  next.config.ts
  package.json
  tsconfig.json
  README.md
```
