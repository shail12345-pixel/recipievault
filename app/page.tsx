"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Bookmark, BookOpen, Check, ChefHat, ChevronDown, Clock3, ExternalLink,
  Heart, House, Instagram, Link2, ListFilter, Menu, Plus, Search, Send,
  ShoppingBasket, SlidersHorizontal, Sparkles, Utensils, X, Youtube
} from "lucide-react";

type Recipe = {
  id: string;
  name: string;
  category: string;
  time: number;
  servings: number;
  ingredients: string[];
  steps: string[];
  sourceUrl: string;
  notes: string;
  image: string;
  favorite: boolean;
  source: string;
};

const starterRecipes: Recipe[] = [
  {
    id: "r1", name: "Lemony orzo with crispy chickpeas", category: "Dinner", time: 25, servings: 2,
    ingredients: ["1 cup orzo", "1 can chickpeas, drained", "1 lemon, zested and juiced", "2 tbsp olive oil", "½ cup crumbled feta", "Fresh dill", "Salt and black pepper"],
    steps: ["Pat the chickpeas dry, then crisp them in olive oil with salt and pepper.", "Boil the orzo in salted water until just tender. Save a little pasta water.", "Toss the orzo with lemon zest, lemon juice, olive oil and a splash of pasta water.", "Fold in feta and dill. Finish with the crispy chickpeas."],
    sourceUrl: "", notes: "Add extra lemon right before serving.", image: "https://images.unsplash.com/photo-1476124369491-e7addf5db371?auto=format&fit=crop&w=1400&q=85", favorite: true, source: "Instagram"
  },
  {
    id: "r2", name: "Brown butter chocolate cookies", category: "Dessert", time: 35, servings: 12,
    ingredients: ["½ cup unsalted butter", "¾ cup brown sugar", "1 egg", "1 tsp vanilla", "1¼ cups flour", "½ tsp baking soda", "¾ cup dark chocolate chunks"],
    steps: ["Brown the butter in a small pan, then cool for 10 minutes.", "Whisk with brown sugar, egg and vanilla.", "Fold in flour and baking soda, then the chocolate.", "Chill briefly and bake at 350°F until the edges are golden."],
    sourceUrl: "", notes: "A little flaky salt on top is worth it.", image: "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=1400&q=85", favorite: false, source: "TikTok"
  },
  {
    id: "r3", name: "Green goddess breakfast toast", category: "Breakfast", time: 10, servings: 1,
    ingredients: ["1 thick slice sourdough", "½ avocado", "2 tbsp Greek yogurt", "A handful of herbs", "½ lemon", "1 egg", "Chili flakes"],
    steps: ["Toast the sourdough until crisp.", "Mash avocado with yogurt, lemon and chopped herbs.", "Cook the egg how you like it.", "Spread the green mixture over toast and add the egg and chili flakes."],
    sourceUrl: "", notes: "Good with parsley, chives or whatever herbs are around.", image: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=1400&q=85", favorite: false, source: "YouTube"
  },
  {
    id: "r4", name: "Tomato, peach & burrata salad", category: "Lunch", time: 15, servings: 2,
    ingredients: ["2 ripe peaches", "2 heirloom tomatoes", "1 ball burrata", "Basil leaves", "2 tbsp olive oil", "1 tbsp balsamic vinegar", "Flaky salt"],
    steps: ["Slice the peaches and tomatoes.", "Arrange on a plate with torn burrata and basil.", "Drizzle with olive oil and balsamic.", "Season with flaky salt and black pepper."],
    sourceUrl: "", notes: "Best when the peaches are really ripe.", image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1400&q=85", favorite: true, source: "Instagram"
  }
];

const categories = ["All recipes", "Breakfast", "Lunch", "Dinner", "Dessert", "Snacks"];
const imageFallback = "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1400&q=85";

function getSourceLabel(url: string, fallback: string) {
  const lower = url.toLowerCase();
  if (lower.includes("tiktok")) return "TikTok";
  if (lower.includes("instagram")) return "Instagram";
  if (lower.includes("youtube") || lower.includes("youtu.be")) return "YouTube";
  return fallback || "Saved recipe";
}

export default function Home() {
  const [recipes, setRecipes] = useState<Recipe[]>(starterRecipes);
  const [hydrated, setHydrated] = useState(false);
  const [activeCategory, setActiveCategory] = useState("All recipes");
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showRecipeForm, setShowRecipeForm] = useState(false);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("recipevault-recipes-v1");
      if (saved) setRecipes(JSON.parse(saved) as Recipe[]);
    } catch {
      // If local storage is unavailable, keep the starter collection in memory.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem("recipevault-recipes-v1", JSON.stringify(recipes));
  }, [recipes, hydrated]);

  const filteredRecipes = useMemo(() => recipes.filter((recipe) => {
    const matchesCategory = activeCategory === "All recipes" || recipe.category === activeCategory;
    const matchesFavorite = !favoritesOnly || recipe.favorite;
    const searchText = `${recipe.name} ${recipe.category} ${recipe.ingredients.join(" ")}`.toLowerCase();
    return matchesCategory && matchesFavorite && searchText.includes(query.toLowerCase());
  }), [recipes, activeCategory, favoritesOnly, query]);

  const featured = recipes[0];
  const favoriteCount = recipes.filter((recipe) => recipe.favorite).length;

  function toggleFavorite(id: string) {
    setRecipes((current) => current.map((recipe) => recipe.id === id ? { ...recipe, favorite: !recipe.favorite } : recipe));
    setSelectedRecipe((current) => current?.id === id ? { ...current, favorite: !current.favorite } : current);
  }

  function openNewRecipe() {
    setEditingId(null);
    setFormError("");
    setShowRecipeForm(true);
  }

  function saveRecipe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    if (!name) {
      setFormError("Give your recipe a name first.");
      return;
    }
    const sourceUrl = String(data.get("sourceUrl") || "").trim();
    const editing = editingId ? recipes.find((recipe) => recipe.id === editingId) : undefined;
    const recipe: Recipe = {
      id: editing?.id || crypto.randomUUID(),
      name,
      category: String(data.get("category") || "Dinner"),
      time: Number(data.get("time") || 0),
      servings: Number(data.get("servings") || 2),
      ingredients: String(data.get("ingredients") || "").split("\n").map((line) => line.trim()).filter(Boolean),
      steps: String(data.get("steps") || "").split("\n").map((line) => line.trim()).filter(Boolean),
      sourceUrl,
      notes: String(data.get("notes") || "").trim(),
      image: editing?.image || imageFallback,
      favorite: editing?.favorite || false,
      source: getSourceLabel(sourceUrl, editing?.source || "My kitchen"),
    };
    setRecipes((current) => editing ? current.map((item) => item.id === editing.id ? recipe : item) : [recipe, ...current]);
    setShowRecipeForm(false);
    setEditingId(null);
    setFormError("");
  }

  function editSelectedRecipe() {
    if (!selectedRecipe) return;
    setEditingId(selectedRecipe.id);
    setSelectedRecipe(null);
    setShowRecipeForm(true);
  }

  function deleteSelectedRecipe() {
    if (!selectedRecipe) return;
    setRecipes((current) => current.filter((recipe) => recipe.id !== selectedRecipe.id));
    setSelectedRecipe(null);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setMobileNav(!mobileNav)}><Menu size={20} /></button>
        <a className="wordmark" href="#"><span className="brand-symbol">r.</span><span>recipe<span className="wordmark-light">vault</span></span></a>
        <nav className="top-links" aria-label="Main navigation">
          <a className="top-link active" href="#collection">My cookbook</a>
          <a className="top-link" href="#how-it-works">How it works</a>
        </nav>
        <div className="top-actions">
          <span className="saved-indicator"><span className="status-dot" /> {hydrated ? "Saved on this device" : "Loading your book"}</span>
          <button className="avatar" aria-label="Profile">S</button>
        </div>
      </header>

      <div className="layout">
        <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
          <div className="sidebar-section">
            <div className="sidebar-label">YOUR SPACE</div>
            <button className="side-link selected" onClick={() => { setActiveCategory("All recipes"); setFavoritesOnly(false); setMobileNav(false); }}><House size={16} /> My cookbook <span>{recipes.length}</span></button>
            <button className={`side-link ${favoritesOnly ? "selected" : ""}`} onClick={() => { setFavoritesOnly(!favoritesOnly); setMobileNav(false); }}><Heart size={16} /> Favorites <span>{favoriteCount}</span></button>
            <button className="side-link" onClick={() => { setActiveCategory("All recipes"); setQuery(""); setFavoritesOnly(false); setMobileNav(false); }}><Bookmark size={16} /> Recently added</button>
          </div>
          <div className="sidebar-section">
            <div className="sidebar-label">COLLECTIONS</div>
            {categories.slice(1).map((category) => (
              <button key={category} className={`side-link ${activeCategory === category ? "selected" : ""}`} onClick={() => { setActiveCategory(category); setFavoritesOnly(false); setMobileNav(false); }}>
                <span className={`category-dot ${category.toLowerCase()}`} /> {category}
              </button>
            ))}
            <button className="side-link muted-link" onClick={openNewRecipe}><Plus size={15} /> New recipe</button>
          </div>
          <div className="sidebar-note">
            <span className="note-icon"><ChefHat size={17} /></span>
            <p className="note-heading">A note from your kitchen</p>
            <p className="note-copy">Keep the recipe. Keep the source. Make it your own.</p>
          </div>
          <div className="sidebar-bottom"><span>RECIPEVAULT</span><span>V 0.1</span></div>
        </aside>

        <section className="main-content" id="collection">
          <div className="welcome-row">
            <div>
              <div className="eyebrow">SUNDAY, IN YOUR KITCHEN</div>
              <h1>Your cookbook<span className="period">.</span></h1>
              <p className="welcome-copy">All the good things you found and want to make again.</p>
            </div>
            <button className="primary-button add-main" onClick={openNewRecipe}><Plus size={17} /> Add a recipe</button>
          </div>

          {featured && activeCategory === "All recipes" && !favoritesOnly && !query && (
            <section className="featured">
              <div className="featured-photo" style={{ backgroundImage: `url("${featured.image}")` }}>
                <span className="photo-label"><Sparkles size={13} /> RECENTLY SAVED</span>
              </div>
              <div className="featured-info">
                <div className="featured-kicker">A GOOD ONE TO MAKE AGAIN</div>
                <h2>{featured.name}</h2>
                <p className="featured-description">Bright, fresh, and easy to pull together. Your saved notes are right here when you need them.</p>
                <div className="recipe-facts"><span><Clock3 size={15} /> {featured.time} min</span><span><Utensils size={15} /> {featured.servings} servings</span></div>
                <button className="text-button" onClick={() => setSelectedRecipe(featured)}>Open recipe <span>↗</span></button>
              </div>
            </section>
          )}

          <div className="collection-heading">
            <div><span className="eyebrow">THE COLLECTION</span><h2>{favoritesOnly ? "Your favorites" : activeCategory === "All recipes" ? "Saved recipes" : activeCategory}</h2></div>
            <span className="result-count">{filteredRecipes.length} {filteredRecipes.length === 1 ? "recipe" : "recipes"}</span>
          </div>

          <div className="toolbar">
            <label className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a recipe or ingredient..." /></label>
            <button className={`filter-button ${favoritesOnly ? "filter-active" : ""}`} onClick={() => setFavoritesOnly(!favoritesOnly)}><SlidersHorizontal size={15} /> Filters <ChevronDown size={14} /></button>
          </div>
          <div className="category-tabs">
            {categories.map((category) => <button key={category} className={`category-tab ${activeCategory === category ? "tab-active" : ""}`} onClick={() => { setActiveCategory(category); setFavoritesOnly(false); }}>{category}</button>)}
          </div>

          <div className="recipe-grid">
            {filteredRecipes.filter((recipe) => !(featured && recipe.id === featured.id && activeCategory === "All recipes" && !favoritesOnly && !query)).map((recipe) => (
              <article className="recipe-card" key={recipe.id}>
                <button className="recipe-image-button" onClick={() => setSelectedRecipe(recipe)} aria-label={`Open ${recipe.name}`}>
                  <div className="recipe-image" style={{ backgroundImage: `url("${recipe.image}")` }} />
                  <span className="image-category">{recipe.category}</span>
                </button>
                <button className={`favorite-button ${recipe.favorite ? "is-favorite" : ""}`} aria-label={recipe.favorite ? "Remove from favorites" : "Add to favorites"} onClick={() => toggleFavorite(recipe.id)}><Heart size={17} fill={recipe.favorite ? "currentColor" : "none"} /></button>
                <div className="recipe-card-copy">
                  <div className="card-source">{recipe.source} <span>·</span> {recipe.time} MIN</div>
                  <button className="recipe-title-button" onClick={() => setSelectedRecipe(recipe)}>{recipe.name}</button>
                  <div className="card-footer"><span>{recipe.ingredients.length} ingredients</span><button onClick={() => setSelectedRecipe(recipe)}>View recipe <span>↗</span></button></div>
                </div>
              </article>
            ))}
            {filteredRecipes.length === 0 && <div className="empty-state"><BookOpen size={28} /><h3>No recipes on this page yet.</h3><p>Try another search, or add something you want to cook.</p><button className="primary-button" onClick={openNewRecipe}><Plus size={16} /> Add a recipe</button></div>}
          </div>

          <section className="import-strip" id="how-it-works">
            <div className="import-mark"><Link2 size={20} /></div>
            <div className="import-copy"><span className="eyebrow">FOUND SOMETHING GOOD?</span><h3>Bring the recipe home.</h3><p>Paste a social post link when you add a recipe. Automatic video-to-recipe extraction is the next build step.</p></div>
            <button className="outline-button" onClick={openNewRecipe}>Save a link <ExternalLink size={14} /></button>
          </section>
        </section>
      </div>

      {showRecipeForm && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowRecipeForm(false); }}>
          <section className="modal recipe-form-modal" role="dialog" aria-modal="true" aria-labelledby="recipe-form-title">
            <div className="modal-heading"><div><span className="eyebrow">ADD TO YOUR COLLECTION</span><h2 id="recipe-form-title">{editingId ? "Edit recipe" : "A recipe to keep."}</h2></div><button className="icon-button" onClick={() => setShowRecipeForm(false)} aria-label="Close"><X size={20} /></button></div>
            <form onSubmit={saveRecipe}>
              <div className="form-grid">
                <label className="form-field full"><span>Recipe name *</span><input name="name" required defaultValue={editingId ? recipes.find((r) => r.id === editingId)?.name : ""} placeholder="e.g. Crispy potato tacos" /></label>
                <label className="form-field"><span>Collection</span><select name="category" defaultValue={editingId ? recipes.find((r) => r.id === editingId)?.category : "Dinner"}>{categories.slice(1).map((category) => <option key={category}>{category}</option>)}</select></label>
                <label className="form-field"><span>Cooking time, minutes</span><input name="time" type="number" min="0" defaultValue={editingId ? recipes.find((r) => r.id === editingId)?.time : 30} /></label>
                <label className="form-field"><span>Servings</span><input name="servings" type="number" min="1" defaultValue={editingId ? recipes.find((r) => r.id === editingId)?.servings : 2} /></label>
                <label className="form-field full"><span>Ingredients <small>one per line</small></span><textarea name="ingredients" rows={4} defaultValue={editingId ? recipes.find((r) => r.id === editingId)?.ingredients.join("\n") : ""} placeholder={"1 cup flour\n2 eggs\n..."} /></label>
                <label className="form-field full"><span>Instructions <small>one step per line</small></span><textarea name="steps" rows={4} defaultValue={editingId ? recipes.find((r) => r.id === editingId)?.steps.join("\n") : ""} placeholder={"Mix the ingredients...\nBake until golden..."} /></label>
                <label className="form-field full"><span>Original social post link</span><input name="sourceUrl" type="url" defaultValue={editingId ? recipes.find((r) => r.id === editingId)?.sourceUrl : ""} placeholder="https://www.tiktok.com/..." /></label>
                <label className="form-field full"><span>Your notes</span><textarea name="notes" rows={2} defaultValue={editingId ? recipes.find((r) => r.id === editingId)?.notes : ""} placeholder="What would you change next time?" /></label>
              </div>
              {formError && <p className="form-error">{formError}</p>}
              <div className="modal-actions"><button type="button" className="quiet-button" onClick={() => setShowRecipeForm(false)}>Cancel</button><button type="submit" className="primary-button"><Check size={16} /> Save recipe</button></div>
            </form>
          </section>
        </div>
      )}

      {selectedRecipe && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRecipe(null); }}>
          <section className="modal detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title">
            <div className="detail-hero" style={{ backgroundImage: `url("${selectedRecipe.image}")` }}><button className="detail-close" onClick={() => setSelectedRecipe(null)} aria-label="Close"><X size={20} /></button><span className="image-category">{selectedRecipe.category}</span></div>
            <div className="detail-body">
              <div className="detail-overline">{selectedRecipe.source} · {selectedRecipe.time} MINUTES · {selectedRecipe.servings} SERVINGS</div>
              <h2 id="detail-title">{selectedRecipe.name}</h2>
              <div className="detail-actions"><button className={`outline-button ${selectedRecipe.favorite ? "favorite-text" : ""}`} onClick={() => toggleFavorite(selectedRecipe.id)}><Heart size={15} fill={selectedRecipe.favorite ? "currentColor" : "none"} /> {selectedRecipe.favorite ? "Saved to favorites" : "Add to favorites"}</button><button className="outline-button" onClick={editSelectedRecipe}>Edit recipe</button></div>
              <div className="detail-columns"><section><h3>Ingredients</h3><ul className="ingredient-list">{selectedRecipe.ingredients.map((ingredient, index) => <li key={index}><span className="ingredient-check"><Check size={12} /></span>{ingredient}</li>)}</ul></section><section><h3>Method</h3><ol className="method-list">{selectedRecipe.steps.map((step, index) => <li key={index}><span>{String(index + 1).padStart(2, "0")}</span>{step}</li>)}</ol></section></div>
              {selectedRecipe.notes && <div className="cook-note"><strong>Your note</strong><p>{selectedRecipe.notes}</p></div>}
              {selectedRecipe.sourceUrl && <a className="source-post" href={selectedRecipe.sourceUrl} target="_blank" rel="noreferrer">Open original post <ExternalLink size={14} /></a>}
              <div className="detail-bottom"><button className="delete-button" onClick={deleteSelectedRecipe}>Delete recipe</button><button className="primary-button" onClick={() => setSelectedRecipe(null)}>Done cooking <Check size={16} /></button></div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
