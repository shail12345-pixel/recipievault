"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Check, ChefHat, ClipboardPaste, Copy, Facebook, Globe, Heart,
  HelpCircle, Instagram, Music2, Pencil, Play, Plus, ScrollText, Search, Trash2, Upload, X, Youtube,
} from "lucide-react";
import { checkProgress, Problem, uploadVideo, type AiProgress, type Draft } from "./lib/getRecipe";
import { splitEstimate } from "./lib/ingredients";
import { readVideoLink } from "./lib/videoLink";
import { recipesFromText, recipesToText } from "./moveRecipes";
import { isUntouchedSample } from "./oldSamples";

type Source = "Instagram" | "YouTube" | "TikTok" | "Facebook" | "Website" | "My kitchen";

export type Recipe = {
  id: string;
  name: string;
  sourceUrl: string;
  source: Source;
  ingredients: string[];
  steps: string[];
  notes: string;
  favorite: boolean;
  createdAt: number; // 0 or less means we don't know the date (moved from the first version)
  ai?: AiProgress; // only there while a recipe from the AI is on its way or waiting to be checked
};

type Sheet = null | "save" | "edit" | "help" | "move" | "upload";

const STORAGE_KEY = "recipevault-v2";
const OLD_STORAGE_KEY = "recipevault-recipes-v1";

const SOURCE_STYLE: Record<Source, { className: string; Icon: typeof Instagram }> = {
  Instagram: { className: "src-instagram", Icon: Instagram },
  YouTube: { className: "src-youtube", Icon: Youtube },
  TikTok: { className: "src-tiktok", Icon: Music2 },
  Facebook: { className: "src-facebook", Icon: Facebook },
  Website: { className: "src-website", Icon: Globe },
  "My kitchen": { className: "src-kitchen", Icon: ChefHat },
};

function detectSource(url: string): Source {
  const u = url.toLowerCase();
  if (!u) return "My kitchen";
  if (u.includes("instagram.com") || u.includes("instagr.am")) return "Instagram";
  if (u.includes("youtube.com") || u.includes("youtu.be")) return "YouTube";
  if (u.includes("tiktok.com")) return "TikTok";
  if (u.includes("facebook.com") || u.includes("fb.watch")) return "Facebook";
  return "Website";
}

// Copied or shared text sometimes has words around the link, so pull out just the URL.
// Links typed without "https://" get it added, otherwise the browser would look for them inside our own site.
function findUrl(text: string): string {
  const full = text.match(/https?:\/\/[^\s]+/i);
  if (full) return full[0].replace(/[).,]+$/, "");
  const known = text.match(/(?:[a-z0-9-]+\.)*(?:instagram\.com|instagr\.am|youtube\.com|youtu\.be|tiktok\.com|facebook\.com|fb\.watch)\/[^\s]+/i);
  if (known) return "https://" + known[0].replace(/[).,]+$/, "");
  const typed = text.trim();
  return /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?$/i.test(typed) ? "https://" + typed : "";
}

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function savedLabel(recipe: Recipe) {
  if (recipe.createdAt <= 0) return recipe.source;
  const saved = new Date(recipe.createdAt);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  let when = formatDate(recipe.createdAt);
  if (saved.toDateString() === new Date().toDateString()) when = "today";
  else if (saved.toDateString() === yesterday.toDateString()) when = "yesterday";
  else if (saved.getFullYear() !== new Date().getFullYear()) when += `, ${saved.getFullYear()}`;
  return `${recipe.source}, ${when}`;
}

// The first version had a category, cooking time and servings. Keep them as a line in the notes.
function oldNotes(r: Record<string, unknown>): string {
  const extra = [
    r.category ? String(r.category) : "",
    Number(r.time) > 0 ? `${Number(r.time)} minutes` : "",
    Number(r.servings) > 0 ? `serves ${Number(r.servings)}` : "",
  ].filter(Boolean).join(", ");
  return [String(r.notes || ""), extra].filter(Boolean).join("\n");
}

// Marks a recipe as waiting for the AI. The app then asks the server for it.
function startAi(file?: string): AiProgress {
  return { waiting: true, startedAt: Date.now(), file };
}

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Date.now()) + Math.random().toString(16).slice(2);
}

function loadRecipes(): Recipe[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved) as Recipe[];
    // Move over anything saved in the first version of the app.
    const old = localStorage.getItem(OLD_STORAGE_KEY);
    if (old) {
      const oldRecipes = JSON.parse(old) as Array<Record<string, unknown>>;
      return oldRecipes
        // Remove the old samples, but keep any the user edited into their own recipe.
        .filter((r) => !isUntouchedSample(r))
        .map((r, i) => {
          const sourceUrl = String(r.sourceUrl || "");
          return {
            id: String(r.id || newId()),
            name: String(r.name || "Saved recipe"),
            sourceUrl,
            source: detectSource(sourceUrl),
            ingredients: Array.isArray(r.ingredients) ? (r.ingredients as string[]) : [],
            steps: Array.isArray(r.steps) ? (r.steps as string[]) : [],
            notes: oldNotes(r),
            favorite: Boolean(r.favorite),
            createdAt: -i, // no real date, but keeps the old order
          };
        });
    }
  } catch {
    // Storage blocked or unreadable: start with an empty book.
  }
  return [];
}

export default function RecipeVault() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [toast, setToast] = useState("");

  // Save sheet
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [saveError, setSaveError] = useState("");

  // Help can open on top of the save sheet, so remember where to go back to.
  const [helpFrom, setHelpFrom] = useState<Sheet>(null);

  // Edit sheet
  const editForm = useRef<HTMLFormElement>(null);
  const [editError, setEditError] = useState("");
  const [askDiscard, setAskDiscard] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);

  const [uploadPercent, setUploadPercent] = useState<number | null>(null); // null when nothing is uploading
  const [uploadError, setUploadError] = useState("");
  const uploadRequest = useRef<AbortController | null>(null);

  // What the AI wrote, while it's open in the edit sheet. It's only saved after someone checks it.
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    setRecipes(loadRecipes());
    setReady(true);

    // Android "Share to RecipeVault" sends the link here as URL parameters.
    const params = new URLSearchParams(window.location.search);
    const shared = [params.get("url"), params.get("text"), params.get("title")].filter(Boolean).join(" ");
    const sharedUrl = findUrl(shared);
    if (sharedUrl) {
      setLink(sharedUrl);
      const title = params.get("title") || "";
      setName(findUrl(title) ? "" : title);
      setSheet("save");
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recipes));
    } catch {
      // Ignore: the recipes stay on screen for this visit.
    }
  }, [recipes, ready]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const openRecipe = recipes.find((r) => r.id === openId) || null;

  function setAi(id: string, ai: AiProgress | undefined) {
    setRecipes((current) => current.map((r) => (r.id === id ? { ...r, ai } : r)));
  }

  // While any recipe is on its way, ask the server about it every 3 seconds. What we're waiting for is saved
  // with the recipe, so this picks up again by itself after the app was closed.
  const latest = useRef({ recipes, openId });
  useEffect(() => { latest.current = { recipes, openId }; });
  const anyWaiting = recipes.some((r) => r.ai?.waiting);

  useEffect(() => {
    if (!ready || !anyWaiting) return;
    let stopped = false;
    (async () => {
      while (!stopped) {
        for (const recipe of latest.current.recipes.filter((r) => r.ai?.waiting)) {
          const before = recipe.ai!;
          const after = await checkProgress(before, recipe.sourceUrl);
          if (stopped) return;
          // Skip the answer if the recipe was changed or deleted while we were asking.
          const now = latest.current.recipes.find((r) => r.id === recipe.id);
          if (after === before || now?.ai !== before) continue;
          setAi(recipe.id, after);
          if (after.draft && latest.current.openId !== recipe.id) setToast("Your recipe is ready to check");
        }
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    })();
    return () => { stopped = true; };
  }, [ready, anyWaiting]);

  // When the AI is done, show its recipe to be checked as soon as nothing else is open on top.
  useEffect(() => {
    if (!openRecipe?.ai?.draft || sheet) return;
    const result = openRecipe.ai.draft;
    // Keep the name the person typed. Only replace the one we made up when they left it empty.
    const madeUpName = openRecipe.name.startsWith(`${openRecipe.source} recipe, `);
    openEdit();
    setDraft({ ...result, name: (madeUpName && result.name) || openRecipe.name });
  }, [openRecipe, sheet]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes
      .filter((r) => !favoritesOnly || r.favorite)
      .filter((r) => !q || `${r.name} ${r.source} ${r.ingredients.join(" ")} ${r.notes}`.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [recipes, query, favoritesOnly]);

  function openHelp() {
    setHelpFrom(sheet);
    setSheet("help");
  }

  function stopUpload() {
    uploadRequest.current?.abort();
    uploadRequest.current = null;
    setUploadPercent(null);
  }

  function openUpload() {
    setUploadError("");
    setSheet("upload");
  }

  async function upload(video: File) {
    if (!openRecipe) return;
    stopUpload();
    setUploadError("");
    setUploadPercent(0);
    const request = new AbortController();
    uploadRequest.current = request;
    // Keep the screen on, because phones stop uploads when they lock. Not every phone allows this.
    const screenOn = await navigator.wakeLock?.request("screen").catch(() => null);
    try {
      const file = await uploadVideo(video, request.signal, setUploadPercent);
      if (request.signal.aborted) return;
      setAi(openRecipe.id, startAi(file));
      setSheet(null);
      stopUpload();
    } catch (error) {
      if (request.signal.aborted) return;
      stopUpload();
      setUploadError(error instanceof Problem ? error.message : "No answer. Check your internet and try again.");
    } finally {
      screenOn?.release();
    }
  }

  function openEdit() {
    setDraft(null);
    setEditError("");
    setAskDiscard(false);
    setSheet("edit");
  }

  function closeRecipe() {
    setOpenId(null);
    setConfirmDelete(false);
  }

  function editHasChanges() {
    if (!editForm.current || !openRecipe) return false;
    const data = new FormData(editForm.current);
    const text = (key: string) => String(data.get(key) || "").replace(/\r\n/g, "\n");
    return (
      text("name") !== openRecipe.name ||
      text("sourceUrl") !== openRecipe.sourceUrl ||
      text("ingredients") !== openRecipe.ingredients.join("\n") ||
      text("steps") !== openRecipe.steps.join("\n") ||
      text("notes") !== openRecipe.notes
    );
  }

  function discardEdit() {
    if (draft && openRecipe) setAi(openRecipe.id, undefined);
    setSheet(null);
  }

  function closeSheet() {
    if (sheet === "help") setSheet(helpFrom);
    else if (sheet === "edit" && editHasChanges()) setAskDiscard(true);
    else {
      if (sheet === "upload") stopUpload();
      setSheet(null);
    }
  }

  // Tapping outside is easy to do by accident, so it never throws away something typed.
  function tapOutside() {
    if (sheet === "save" && (link || name)) return;
    if (sheet === "upload" && uploadPercent !== null) return;
    closeSheet();
  }

  // Make the phone's Back button close what's open instead of leaving RecipeVault.
  // While something is open we keep one extra history entry, and Back uses it up.
  const somethingOpen = !!openRecipe || sheet !== null;
  const [backPresses, setBackPresses] = useState(0);
  const skipNextBack = useRef(false);
  const goBack = useRef(() => {});

  useEffect(() => {
    goBack.current = () => {
      if (sheet) closeSheet();
      else if (openRecipe) closeRecipe();
    };
  });

  useEffect(() => {
    const onPopState = () => {
      if (skipNextBack.current) skipNextBack.current = false;
      else goBack.current();
      setBackPresses((n) => n + 1);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!ready || skipNextBack.current) return;
    const hasExtraEntry = Boolean(window.history.state?.recipeVaultOpen);
    if (somethingOpen && !hasExtraEntry) {
      window.history.pushState({ ...window.history.state, recipeVaultOpen: true }, "");
    } else if (!somethingOpen && hasExtraEntry) {
      skipNextBack.current = true;
      window.history.back();
    }
  }, [ready, somethingOpen, backPresses]);

  function addMovedRecipes(moved: Recipe[]) {
    const have = new Set(recipes.map((r) => r.id));
    const added = moved.filter((r) => !have.has(r.id) && have.add(r.id));
    setRecipes((current) => [...current, ...added]);
    setSheet(null);
    setToast(added.length === 0 ? "Already here" : added.length === 1 ? "1 recipe added" : `${added.length} recipes added`);
  }

  function startSave() {
    setLink("");
    setName("");
    setSaveError("");
    setSheet("save");
  }

  async function pasteLink() {
    setSaveError("");
    try {
      const text = await navigator.clipboard.readText();
      const url = findUrl(text);
      if (url) setLink(url);
      else setSaveError("No link found. Copy the video's link first, then tap Paste again.");
    } catch {
      setSaveError("Your phone didn't allow pasting. Press and hold the box below, then tap Paste.");
    }
  }

  function saveNew(event: FormEvent) {
    event.preventDefault();
    const url = findUrl(link);
    if (link.trim() && !url) {
      setSaveError("That doesn't look like a link. Copy the video's link and paste it again.");
      return;
    }
    const source = detectSource(url);
    const finalName = name.trim() || (url ? `${source} recipe, ${formatDate(Date.now())}` : "");
    if (!finalName) {
      setSaveError("Paste a link or type a name for your recipe.");
      return;
    }
    const recipe: Recipe = {
      id: newId(), name: finalName, sourceUrl: url, source,
      ingredients: [], steps: [], notes: "", favorite: false, createdAt: Date.now(),
      // Start getting the recipe right away if the AI can open this link.
      ...(readVideoLink(url) && { ai: startAi() }),
    };
    setRecipes((current) => [recipe, ...current]);
    setSheet(null);
    if (url) setOpenId(recipe.id);
    setToast("Recipe saved");
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openRecipe) return;
    const data = new FormData(event.currentTarget);
    const lines = (key: string) =>
      String(data.get(key) || "").split("\n").map((l) => l.trim()).filter(Boolean);
    const typedUrl = String(data.get("sourceUrl") || "").trim();
    const url = findUrl(typedUrl);
    if (typedUrl && !url) {
      setAskDiscard(false);
      setEditError("The video link doesn't look right. Paste it again, or leave it empty.");
      return;
    }
    const updated: Recipe = {
      ...openRecipe,
      name: String(data.get("name") || "").trim() || openRecipe.name,
      sourceUrl: url,
      source: detectSource(url),
      ingredients: lines("ingredients"),
      steps: lines("steps"),
      notes: String(data.get("notes") || "").trim(),
    };
    // The person has checked the AI's recipe, typed their own, or changed the video. Either way, we're done with the AI.
    if (draft || updated.ingredients.length || updated.steps.length || url !== openRecipe.sourceUrl) delete updated.ai;
    setRecipes((current) => current.map((r) => (r.id === updated.id ? updated : r)));
    setSheet(null);
    setToast("Changes saved");
  }

  function toggleFavorite(id: string) {
    setRecipes((current) => current.map((r) => (r.id === id ? { ...r, favorite: !r.favorite } : r)));
  }

  function deleteOpen() {
    if (!openRecipe) return;
    setRecipes((current) => current.filter((r) => r.id !== openRecipe.id));
    setOpenId(null);
    setConfirmDelete(false);
    setToast("Recipe deleted");
  }

  return (
    <div className="rv">
      {openRecipe ? (
        <RecipePage
          recipe={openRecipe}
          confirmDelete={confirmDelete}
          onBack={closeRecipe}
          onFavorite={() => toggleFavorite(openRecipe.id)}
          onEdit={openEdit}
          onRead={() => setAi(openRecipe.id, startAi(openRecipe.ai?.file))}
          onUpload={openUpload}
          onAskDelete={() => setConfirmDelete(true)}
          onCancelDelete={() => setConfirmDelete(false)}
          onDelete={deleteOpen}
        />
      ) : (
        <main className="page">
          <header className="topbar">
            <div className="brand">
              <span className="brand-mark" aria-hidden="true" />
              <span className="brand-name">RecipeVault</span>
            </div>
            <button className="help-btn" onClick={openHelp}>
              <HelpCircle size={22} aria-hidden="true" /> Help
            </button>
          </header>

          <section className="hero">
            <h1>Your recipes</h1>
            <button className="btn btn-primary btn-block" onClick={startSave}>
              <Plus size={22} strokeWidth={2.5} /> Save a recipe
            </button>
          </section>

          {ready && recipes.length > 0 && (
            <>
              <div className="controls">
                <label className="search">
                  <Search size={20} aria-hidden="true" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by name or ingredient"
                    aria-label="Search your recipes"
                  />
                  {query && (
                    <button className="clear" onClick={() => setQuery("")} aria-label="Clear search"><X size={18} /></button>
                  )}
                </label>
                <div className="filters">
                  <button aria-pressed={!favoritesOnly} onClick={() => setFavoritesOnly(false)}>All {recipes.length}</button>
                  <button aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(true)}>Favorites {recipes.filter((r) => r.favorite).length}</button>
                </div>
              </div>

              {visible.length > 0 && (
                <ul className="list">
                  {visible.map((r) => (
                    <li key={r.id}>
                      <button className="row" onClick={() => setOpenId(r.id)}>
                        <span className="row-text">
                          <span className="row-title">{r.name}</span>
                          <span className="meta"><SourceIcon source={r.source} /> {r.ai?.waiting ? "Getting your recipe…" : r.ai?.draft ? "Ready to check" : savedLabel(r)}</span>
                        </span>
                        {r.favorite && <Heart className="row-heart" size={22} fill="currentColor" role="img" aria-label="Favorite" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {visible.length === 0 && (
                <p className="no-results">{favoritesOnly && !query ? "No favorites yet. Tap the heart on a recipe to add it here." : "No recipes match your search."}</p>
              )}
            </>
          )}

          {ready && recipes.length === 0 && (
            <section className="empty">
              <h2>Save your first recipe</h2>
              <ol className="howto">
                <li><span className="num">1</span><span>See a recipe video on Instagram, YouTube, TikTok or Facebook? Tap <b>Share</b>, then <b>Copy link</b>.</span></li>
                <li><span className="num">2</span><span>Come back here and tap <b>Save a recipe</b>.</span></li>
                <li><span className="num">3</span><span>Tap <b>Paste link</b>, give it a name, and you&apos;re done.</span></li>
              </ol>
              <button className="link-btn" onClick={openHelp}>Show me where Copy link is</button>
              <button className="link-btn" onClick={() => setSheet("move")}>Bring over recipes I already saved</button>
            </section>
          )}
        </main>
      )}

      {sheet === "save" && (
        <BottomSheet title="Save a recipe" onClose={closeSheet} onTapOutside={tapOutside}>
          <form onSubmit={saveNew} className="form">
            <button type="button" className="btn btn-paste btn-block" onClick={pasteLink}>
              <ClipboardPaste size={22} /> Paste link
            </button>
            <label className="field">
              <span>Video link</span>
              <input
                value={link}
                onChange={(e) => { setLink(e.target.value); setSaveError(""); }}
                placeholder="Or press and hold here to paste"
                inputMode="url"
                autoComplete="off"
              />
            </label>
            {findUrl(link) && (
              <p className="detected"><Check size={18} /> {detectSource(findUrl(link))} link added</p>
            )}
            <label className="field">
              <span>Name <small>(optional)</small></span>
              <input value={name} onChange={(e) => { setName(e.target.value); setSaveError(""); }} placeholder="e.g. Paneer butter masala" />
            </label>
            {saveError && <p className="error" role="alert">{saveError}</p>}
            <button type="submit" className="btn btn-primary btn-block"><Check size={22} strokeWidth={2.5} /> Save</button>
            <button type="button" className="link-btn" onClick={openHelp}>How do I copy a video&apos;s link?</button>
          </form>
        </BottomSheet>
      )}

      {sheet === "edit" && openRecipe && (
        <BottomSheet title={draft ? "Check the recipe" : "Edit recipe"} onClose={closeSheet} onTapOutside={tapOutside}>
          <form ref={editForm} onSubmit={saveEdit} className="form">
            {draft && <p className="check-note">AI wrote this from the video, and it can make mistakes. Check it, especially the amounts, then tap <b>Save changes</b>. {draft.ingredients.some((line) => splitEstimate(line).estimate) && <>The video didn&apos;t give the amounts marked <span className="estimate">(estimated)</span>, so those are suggestions.</>}</p>}
            <label className="field"><span>Name</span><input name="name" defaultValue={(draft || openRecipe).name} /></label>
            <label className="field"><span>Video link</span><input name="sourceUrl" defaultValue={openRecipe.sourceUrl} inputMode="url" /></label>
            <IngredientsField lines={(draft || openRecipe).ingredients} showList={!!draft} />
            <label className="field"><span>Steps <small>(one per line)</small></span>
              <textarea name="steps" rows={5} defaultValue={(draft || openRecipe).steps.join("\n")} placeholder={"Wash the rice\nFry the onion until golden"} />
            </label>
            <label className="field"><span>Notes</span>
              <textarea name="notes" rows={3} defaultValue={openRecipe.notes} placeholder="Less chili next time" />
            </label>
            <div className="sheet-foot">
              {editError && <p className="error" role="alert">{editError}</p>}
              {askDiscard && (
                <div className="confirm" role="alert">
                  <p>You have changes that aren&apos;t saved.</p>
                  <div className="confirm-row">
                    <button type="button" className="btn btn-secondary" onClick={() => setAskDiscard(false)}>Keep editing</button>
                    <button type="button" className="btn btn-danger" onClick={discardEdit}>Don&apos;t save</button>
                  </div>
                </div>
              )}
              <button type="submit" className="btn btn-primary btn-block"><Check size={22} strokeWidth={2.5} /> Save changes</button>
            </div>
          </form>
        </BottomSheet>
      )}

      {sheet === "upload" && openRecipe && (
        <BottomSheet title="Get recipe from video" onClose={closeSheet} onTapOutside={tapOutside}>
          <UploadVideo
            percent={uploadPercent}
            error={uploadError}
            onChoose={upload}
          />
        </BottomSheet>
      )}

      {sheet === "help" && (
        <BottomSheet title="How to save a video" onClose={closeSheet} onTapOutside={tapOutside}>
          <p className="help-lead">Every app has a <b>Share</b> button. Tap it, then tap <b>Copy link</b>.</p>
          <ul className="help-list">
            <li><SourceIcon source="Instagram" /><span><b>Instagram</b>Tap the paper plane under the video, then <b>Copy link</b>.</span></li>
            <li><SourceIcon source="YouTube" /><span><b>YouTube</b>Tap <b>Share</b>, then <b>Copy link</b>.</span></li>
            <li><SourceIcon source="TikTok" /><span><b>TikTok</b>Tap the arrow on the right side, then <b>Copy link</b>.</span></li>
            <li><SourceIcon source="Facebook" /><span><b>Facebook</b>Tap <b>Share</b>, then <b>Copy link</b>.</span></li>
          </ul>
          <p className="help-lead">Then come back here, tap <b>Save a recipe</b>, and tap <b>Paste link</b>.</p>
          <div className="tip">
            <b>Tip: put RecipeVault on your home screen</b>
            <p><b>iPhone:</b> In Safari, tap the Share button, then <b>Add to Home Screen</b>. The new icon starts with an empty list. To bring over recipes you saved in Safari, tap <b>Move my recipes</b> below.</p>
            <p><b>Android:</b> In Chrome, tap ⋮, then <b>Add to Home screen</b>. After that, you can tap Share on a video and pick RecipeVault.</p>
            <button className="btn btn-secondary btn-block" onClick={() => setSheet("move")}>Move my recipes</button>
          </div>
          <div className="sheet-foot">
            <button className="btn btn-primary btn-block" onClick={closeSheet}>Got it</button>
          </div>
        </BottomSheet>
      )}

      {sheet === "move" && (
        <BottomSheet title="Move my recipes" onClose={closeSheet} onTapOutside={tapOutside}>
          <MoveRecipes recipes={recipes} onAdd={addMovedRecipes} />
        </BottomSheet>
      )}

      {toast && <div className="toast" role="status"><Check size={20} /> {toast}</div>}
    </div>
  );
}

function SourceIcon({ source }: { source: Source }) {
  const { className, Icon } = SOURCE_STYLE[source];
  return <Icon className={`source-icon ${className}`} size={18} aria-hidden="true" />;
}

// Shows guessed amounts in a lighter color, so people know to check them.
function IngredientText({ line }: { line: string }) {
  const { estimate, rest } = splitEstimate(line);
  return <>{estimate && <span className="estimate">{estimate} </span>}{rest}</>;
}

// Text boxes can only have one color. So on the "Check the recipe" screen the ingredients are a list first,
// and turn into a text box when someone wants to change them.
function IngredientsField({ lines, showList }: { lines: string[]; showList: boolean }) {
  const [editing, setEditing] = useState(!showList);
  return (
    <>
      {!editing && (
        <div className="field">
          <span>Ingredients</span>
          <ul className="check-list">{lines.map((line, i) => <li key={i}><IngredientText line={line} /></li>)}</ul>
          <button type="button" className="btn btn-secondary btn-block" onClick={() => setEditing(true)}><Pencil size={20} aria-hidden="true" /> Change ingredients</button>
        </div>
      )}
      <label className="field" hidden={!editing}><span>Ingredients <small>(one per line)</small></span>
        <textarea name="ingredients" rows={showList ? Math.max(5, lines.length + 1) : 5} defaultValue={lines.join("\n")} placeholder={"2 cups rice\n1 onion"} />
      </label>
    </>
  );
}

function UploadVideo(props: {
  percent: number | null; // null when nothing is uploading
  error: string;
  onChoose: (video: File) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="form">
      {props.percent !== null ? (
        <div className="block">
          <h2 role="status">Uploading…</h2>
          <progress max={100} value={props.percent} aria-label="Upload progress" />
          <p>{props.percent}% uploaded</p>
          <p>This can take a few minutes. Keep this page open until it&apos;s done.</p>
        </div>
      ) : (
        <>
          <p>Record your screen while the video plays, then upload the recording. We&apos;ll write the recipe from that.</p>
          <div className="block">
            <h2>On an iPhone</h2>
            <ol className="steps upload-steps">
              <li><span className="num">1</span><span>Swipe down from the top right corner to open <b>Control Center</b>.</span></li>
              <li><span className="num">2</span><span>Tap the <b>record button</b>, a circle with a dot in it. If it&apos;s not there, tap <b>+</b>, then <b>Add a Control</b>, and pick <b>Screen Recording</b>.</span></li>
              <li><span className="num">3</span><span>Play the whole video with the sound on. If the recipe is written under it, scroll through that too.</span></li>
              <li><span className="num">4</span><span>Tap the red button at the top of the screen to stop.</span></li>
              <li><span className="num">5</span><span>Come back here, tap <b>Upload video</b> and choose it from <b>Photos</b>.</span></li>
            </ol>
          </div>
          <div className="block">
            <h2>On an Android phone</h2>
            <ol className="steps upload-steps">
              <li><span className="num">1</span><span>Swipe down twice from the top and tap <b>Screen record</b>.</span></li>
              <li><span className="num">2</span><span>Turn on <b>device audio</b> or <b>media sounds</b>, then tap <b>Start</b>.</span></li>
              <li><span className="num">3</span><span>Play the whole video. If the recipe is written under it, scroll through that too.</span></li>
              <li><span className="num">4</span><span>Swipe down and tap <b>Stop</b>.</span></li>
              <li><span className="num">5</span><span>Come back here, tap <b>Upload video</b> and choose the recording.</span></li>
            </ol>
          </div>
          <p className="move-note">The recording goes to Google&apos;s AI to be read and is deleted within 2 days. Don&apos;t record anything private, like messages.</p>
          <div className="sheet-foot">
            {props.error && <p className="error" role="alert">{props.error}</p>}
            <button className="btn btn-primary btn-block" onClick={() => picker.current?.click()}><Upload size={22} aria-hidden="true" /> Upload video</button>
          </div>
        </>
      )}
      <input
        ref={picker}
        type="file"
        accept="video/*"
        hidden
        onChange={(event) => {
          const video = event.target.files?.[0];
          event.target.value = "";
          if (video) props.onChoose(video);
        }}
      />
    </div>
  );
}

function RecipePage(props: {
  recipe: Recipe;
  confirmDelete: boolean;
  onBack: () => void;
  onFavorite: () => void;
  onEdit: () => void;
  onRead: () => void;
  onUpload: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const { recipe } = props;
  const hasDetails = recipe.ingredients.length > 0 || recipe.steps.length > 0;
  const canReadLink = !!readVideoLink(recipe.sourceUrl);
  const { waiting, error, canRetry, file } = recipe.ai || {};

  useEffect(() => { window.scrollTo(0, 0); }, [recipe.id]);

  return (
    <main className="page">
      <header className="topbar">
        <button className="back" onClick={props.onBack}><ArrowLeft size={22} /> All recipes</button>
        <button
          className={`icon-btn ${recipe.favorite ? "is-fav" : ""}`}
          onClick={props.onFavorite}
          aria-label={recipe.favorite ? "Remove from favorites" : "Add to favorites"}
          aria-pressed={recipe.favorite}
        >
          <Heart size={26} fill={recipe.favorite ? "currentColor" : "none"} />
        </button>
      </header>

      {/* The whole recipe sits on one card, like an index card from a recipe box. */}
      <article className="recipe-card">
        <header className="card-head">
          <h1>{recipe.name}</h1>
          <p className="meta"><SourceIcon source={recipe.source} /> {savedLabel(recipe)}</p>
        </header>

        {recipe.sourceUrl && (
          <div className="card-part">
            <a className="btn btn-primary btn-block" href={recipe.sourceUrl} target="_blank" rel="noreferrer">
              <Play size={22} aria-hidden="true" /> Watch the video
            </a>
          </div>
        )}

        {recipe.ingredients.length > 0 && (
          <section>
            <h2>Ingredients</h2>
            <ul className="ingredients">{recipe.ingredients.map((item, i) => <li key={i}><IngredientText line={item} /></li>)}</ul>
          </section>
        )}
        {recipe.steps.length > 0 && (
          <section>
            <h2>Steps</h2>
            <ol className="steps">{recipe.steps.map((step, i) => <li key={i}><span className="num">{i + 1}</span><span>{step}</span></li>)}</ol>
          </section>
        )}
        {!hasDetails && (
          <div className="card-part">
            {waiting ? (
              <div role="status">
                <h2>Getting your recipe…</h2>
                <p>This usually takes about a minute. You can leave this page and come back.</p>
              </div>
            ) : (
              <>
                {error ? <p className="error" role="alert">{error}</p> : <p>Want the ingredients and steps here while you cook?</p>}
                {(canReadLink || file) && (!error || canRetry) && (
                  <button className="btn btn-secondary btn-block" onClick={props.onRead}>
                    <ScrollText size={20} aria-hidden="true" /> {error ? "Try again" : "Get recipe from video"}
                  </button>
                )}
                {recipe.sourceUrl && (!canReadLink || error) && (
                  <div>
                    <button className="btn btn-secondary btn-block" onClick={props.onUpload}>
                      <Upload size={20} aria-hidden="true" /> {canReadLink ? "Upload a recording instead" : "Get recipe from video"}
                    </button>
                    <p className="read-note">{canReadLink ? "Record your screen while the video plays" : "We can't open this link ourselves. Upload a screen recording"} and we&apos;ll write the recipe for you.</p>
                  </div>
                )}
              </>
            )}
            <button className="btn btn-secondary btn-block" onClick={props.onEdit}><Pencil size={20} aria-hidden="true" /> {recipe.sourceUrl ? "Type the recipe in" : "Add ingredients and steps"}</button>
          </div>
        )}
        {recipe.notes && (
          <section>
            <h2>Notes</h2>
            <p className="notes">{recipe.notes}</p>
          </section>
        )}
      </article>

      <section className="detail-actions">
        {hasDetails && <button className="btn btn-secondary" onClick={props.onEdit}><Pencil size={20} /> Edit</button>}
        {props.confirmDelete ? (
          <div className="confirm">
            <p>Delete this recipe?</p>
            <div className="confirm-row">
              <button className="btn btn-secondary" onClick={props.onCancelDelete}>Keep it</button>
              <button className="btn btn-danger" onClick={props.onDelete}><Trash2 size={20} /> Delete</button>
            </div>
          </div>
        ) : (
          <button className="btn btn-ghost-danger" onClick={props.onAskDelete}><Trash2 size={20} /> Delete recipe</button>
        )}
      </section>
    </main>
  );
}

function MoveRecipes({ recipes, onAdd }: { recipes: Recipe[]; onAdd: (moved: Recipe[]) => void }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState("");

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(recipesToText(recipes));
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  }

  function add(text: string) {
    const moved = recipesFromText(text);
    if (moved && moved.length > 0) onAdd(moved);
    else setError("No recipes found. Tap Copy my recipes in the place where you saved them, then come back and paste.");
  }

  async function pasteAll() {
    setError("");
    try {
      add(await navigator.clipboard.readText());
    } catch {
      setError("Your phone didn't allow pasting. Press and hold the box below, then tap Paste.");
    }
  }

  return (
    <div className="form">
      <div className="block">
        <h2>1. Where your recipes are now</h2>
        {recipes.length > 0 ? (
          <>
            <button className="btn btn-primary btn-block" onClick={copyAll}><Copy size={22} /> Copy my recipes</button>
            {copied && <p className="detected" role="status"><Check size={18} /> Copied. Now open the other RecipeVault.</p>}
            {copyFailed && (
              <label className="field">
                <span>Press and hold, tap Select All, then Copy</span>
                <textarea readOnly rows={4} value={recipesToText(recipes)} />
              </label>
            )}
          </>
        ) : (
          <p>There are no recipes here yet. Open RecipeVault where you saved them, like Safari. Tap the question mark at the top, then <b>Move my recipes</b>, then <b>Copy my recipes</b>.</p>
        )}
      </div>
      <div className="block">
        <h2>2. Where you want them</h2>
        <p>Open this page there, then tap the button.</p>
        <button className="btn btn-paste btn-block" onClick={pasteAll}><ClipboardPaste size={22} /> Paste my recipes</button>
        <label className="field">
          <span>Or paste them here</span>
          <textarea rows={2} value={pasted} onChange={(e) => { setPasted(e.target.value); setError(""); }} placeholder="Press and hold to paste" />
        </label>
        {pasted.trim() && <button className="btn btn-secondary btn-block" onClick={() => add(pasted)}>Add these recipes</button>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <p className="move-note">Nothing gets deleted. To keep a backup, copy your recipes and paste them into a message to yourself.</p>
    </div>
  );
}

function BottomSheet({ title, onClose, onTapOutside, children }: {
  title: string;
  onClose: () => void;
  onTapOutside: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  // Screen readers and keyboards should start inside the sheet, then go back to where they were.
  const sheetRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();
    return () => before?.focus();
  }, []);

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onTapOutside(); }}>
      <section ref={sheetRef} tabIndex={-1} className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={24} /></button>
        </div>
        {children}
      </section>
    </div>
  );
}
