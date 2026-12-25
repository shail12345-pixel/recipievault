"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Check, ChefHat, ClipboardPaste, ExternalLink, Facebook, Globe, Heart,
  HelpCircle, Instagram, Music2, Pencil, Plus, Search, Trash2, X, Youtube,
} from "lucide-react";
import { isUntouchedSample } from "./oldSamples";

type Source = "Instagram" | "YouTube" | "TikTok" | "Facebook" | "Website" | "My kitchen";

type Recipe = {
  id: string;
  name: string;
  sourceUrl: string;
  source: Source;
  ingredients: string[];
  steps: string[];
  notes: string;
  favorite: boolean;
  createdAt: number;
};

type Sheet = null | "save" | "edit" | "help";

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
function findUrl(text: string): string {
  const match = text.match(/https?:\/\/[^\s]+/i);
  return match ? match[0].replace(/[).,]+$/, "") : "";
}

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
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
            notes: String(r.notes || ""),
            favorite: Boolean(r.favorite),
            createdAt: Date.now() - i,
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

  const [confirmDelete, setConfirmDelete] = useState(false);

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
      window.history.replaceState(null, "", window.location.pathname);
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

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes
      .filter((r) => !favoritesOnly || r.favorite)
      .filter((r) => !q || `${r.name} ${r.ingredients.join(" ")} ${r.notes}`.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [recipes, query, favoritesOnly]);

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
    const url = findUrl(link) || link.trim();
    const source = detectSource(url);
    const finalName = name.trim() || (url ? `${source} recipe, ${formatDate(Date.now())}` : "");
    if (!finalName) {
      setSaveError("Paste a link or type a name for your recipe.");
      return;
    }
    const recipe: Recipe = {
      id: newId(), name: finalName, sourceUrl: url, source,
      ingredients: [], steps: [], notes: "", favorite: false, createdAt: Date.now(),
    };
    setRecipes((current) => [recipe, ...current]);
    setSheet(null);
    setToast("Recipe saved");
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openRecipe) return;
    const data = new FormData(event.currentTarget);
    const lines = (key: string) =>
      String(data.get(key) || "").split("\n").map((l) => l.trim()).filter(Boolean);
    const url = String(data.get("sourceUrl") || "").trim();
    const updated: Recipe = {
      ...openRecipe,
      name: String(data.get("name") || "").trim() || openRecipe.name,
      sourceUrl: url,
      source: detectSource(url),
      ingredients: lines("ingredients"),
      steps: lines("steps"),
      notes: String(data.get("notes") || "").trim(),
    };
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
          onBack={() => { setOpenId(null); setConfirmDelete(false); }}
          onFavorite={() => toggleFavorite(openRecipe.id)}
          onEdit={() => setSheet("edit")}
          onAskDelete={() => setConfirmDelete(true)}
          onCancelDelete={() => setConfirmDelete(false)}
          onDelete={deleteOpen}
        />
      ) : (
        <main className="page">
          <header className="topbar">
            <div className="brand">
              <span className="brand-mark" aria-hidden="true">r</span>
              <span className="brand-name">RecipeVault</span>
            </div>
            <button className="icon-btn" onClick={() => setSheet("help")} aria-label="How to use RecipeVault">
              <HelpCircle size={24} />
            </button>
          </header>

          <section className="hero">
            <h1>Your recipes</h1>
            <p className="subtle">
              {ready ? (recipes.length === 1 ? "1 saved recipe" : `${recipes.length} saved recipes`) : "\u00a0"}
            </p>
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
                    placeholder="Search your recipes"
                    aria-label="Search your recipes"
                  />
                  {query && (
                    <button className="clear" onClick={() => setQuery("")} aria-label="Clear search"><X size={18} /></button>
                  )}
                </label>
                <div className="chips" role="tablist">
                  <button role="tab" aria-selected={!favoritesOnly} className={`chip ${!favoritesOnly ? "chip-on" : ""}`} onClick={() => setFavoritesOnly(false)}>All</button>
                  <button role="tab" aria-selected={favoritesOnly} className={`chip ${favoritesOnly ? "chip-on" : ""}`} onClick={() => setFavoritesOnly(true)}>
                    <Heart size={16} /> Favorites
                  </button>
                </div>
              </div>

              <ul className="list">
                {visible.map((r) => (
                  <li key={r.id}>
                    <button className="row" onClick={() => setOpenId(r.id)}>
                      <SourceTile source={r.source} />
                      <span className="row-text">
                        <span className="row-title">{r.name}</span>
                        <span className="row-meta">{r.source} · Saved {formatDate(r.createdAt)}</span>
                      </span>
                      {r.favorite && <Heart className="row-heart" size={20} fill="currentColor" aria-label="Favorite" />}
                    </button>
                  </li>
                ))}
              </ul>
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
              <button className="link-btn" onClick={() => setSheet("help")}>Show me where Copy link is</button>
            </section>
          )}
        </main>
      )}

      {sheet === "save" && (
        <BottomSheet title="Save a recipe" onClose={() => setSheet(null)}>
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
            <button type="button" className="link-btn" onClick={() => setSheet("help")}>How do I copy a video&apos;s link?</button>
          </form>
        </BottomSheet>
      )}

      {sheet === "edit" && openRecipe && (
        <BottomSheet title="Edit recipe" onClose={() => setSheet(null)}>
          <form onSubmit={saveEdit} className="form">
            <label className="field"><span>Name</span><input name="name" defaultValue={openRecipe.name} /></label>
            <label className="field"><span>Video link</span><input name="sourceUrl" defaultValue={openRecipe.sourceUrl} inputMode="url" /></label>
            <label className="field"><span>Ingredients <small>(one per line)</small></span>
              <textarea name="ingredients" rows={5} defaultValue={openRecipe.ingredients.join("\n")} placeholder={"2 cups rice\n1 onion"} />
            </label>
            <label className="field"><span>Steps <small>(one per line)</small></span>
              <textarea name="steps" rows={5} defaultValue={openRecipe.steps.join("\n")} placeholder={"Wash the rice\nFry the onion until golden"} />
            </label>
            <label className="field"><span>Notes</span>
              <textarea name="notes" rows={3} defaultValue={openRecipe.notes} placeholder="Less chili next time" />
            </label>
            <button type="submit" className="btn btn-primary btn-block"><Check size={22} strokeWidth={2.5} /> Save changes</button>
          </form>
        </BottomSheet>
      )}

      {sheet === "help" && (
        <BottomSheet title="How to save a video" onClose={() => setSheet(null)}>
          <p className="help-lead">Every app has a <b>Share</b> button. Tap it, then tap <b>Copy link</b>.</p>
          <ul className="help-list">
            <li><SourceTile source="Instagram" /><span><b>Instagram</b>Tap the paper plane under the video, then <b>Copy link</b>.</span></li>
            <li><SourceTile source="YouTube" /><span><b>YouTube</b>Tap <b>Share</b>, then <b>Copy link</b>.</span></li>
            <li><SourceTile source="TikTok" /><span><b>TikTok</b>Tap the arrow on the right side, then <b>Copy link</b>.</span></li>
            <li><SourceTile source="Facebook" /><span><b>Facebook</b>Tap <b>Share</b>, then <b>Copy link</b>.</span></li>
          </ul>
          <p className="help-lead">Then come back here, tap <b>Save a recipe</b>, and tap <b>Paste link</b>.</p>
          <div className="tip">
            <b>Tip: put RecipeVault on your home screen</b>
            <p>iPhone: in Safari, tap the Share button, then <b>Add to Home Screen</b>.<br />Android: in Chrome, tap ⋮, then <b>Add to Home screen</b>. After that, RecipeVault shows up when you tap Share in other apps.</p>
          </div>
          <button className="btn btn-primary btn-block" onClick={() => setSheet(null)}>Got it</button>
        </BottomSheet>
      )}

      {toast && <div className="toast" role="status"><Check size={20} /> {toast}</div>}
    </div>
  );
}

function SourceTile({ source }: { source: Source }) {
  const { className, Icon } = SOURCE_STYLE[source];
  return (
    <span className={`tile ${className}`} aria-hidden="true">
      <Icon size={24} />
    </span>
  );
}

function RecipePage(props: {
  recipe: Recipe;
  confirmDelete: boolean;
  onBack: () => void;
  onFavorite: () => void;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const { recipe } = props;
  const hasDetails = recipe.ingredients.length > 0 || recipe.steps.length > 0;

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

      <section className="detail-head">
        <div className="detail-meta"><SourceTile source={recipe.source} /> {recipe.source} · Saved {formatDate(recipe.createdAt)}</div>
        <h1>{recipe.name}</h1>
        {recipe.sourceUrl && (
          <a className="btn btn-primary btn-block" href={recipe.sourceUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={22} /> Watch the video
          </a>
        )}
      </section>

      {hasDetails ? (
        <>
          {recipe.ingredients.length > 0 && (
            <section className="block">
              <h2>Ingredients</h2>
              <ul className="ingredients">{recipe.ingredients.map((item, i) => <li key={i}>{item}</li>)}</ul>
            </section>
          )}
          {recipe.steps.length > 0 && (
            <section className="block">
              <h2>Steps</h2>
              <ol className="steps">{recipe.steps.map((step, i) => <li key={i}><span className="num">{i + 1}</span><span>{step}</span></li>)}</ol>
            </section>
          )}
        </>
      ) : (
        <section className="block soft">
          <p>Want the ingredients and steps right here while you cook?</p>
          <button className="btn btn-secondary" onClick={props.onEdit}><Pencil size={20} /> Add ingredients &amp; steps</button>
        </section>
      )}

      {recipe.notes && (
        <section className="block notes">
          <h2>Notes</h2>
          <p>{recipe.notes}</p>
        </section>
      )}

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

function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={24} /></button>
        </div>
        {children}
      </section>
    </div>
  );
}
