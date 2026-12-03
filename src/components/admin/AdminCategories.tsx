import React, { useState } from 'react';
import { Compass, Plus, Trash2, Check, Sparkles, TrendingUp, Layers } from 'lucide-react';
import { MovieItem } from '../../types/movie';

interface AdminCategoriesProps {
  movies: MovieItem[];
  onSaveMovie: (movie: MovieItem) => Promise<boolean>;
}

export const AdminCategories: React.FC<AdminCategoriesProps> = ({ movies, onSaveMovie }) => {
  const [categories, setCategories] = useState([
    { id: 'cat_action', name: 'Action & Adventure', slug: 'action', description: 'High-octane blockbusters and thrilling expeditions.' },
    { id: 'cat_scifi', name: 'Sci-Fi & Cosmos', slug: 'sci-fi', description: 'Space exploration, neural networks, and future technology.' },
    { id: 'cat_cyber', name: 'Cyberpunk', slug: 'cyberpunk', description: 'Dystopian neon cityscapes, codebreakers, and androids.' },
    { id: 'cat_fantasy', name: 'Dark Fantasy', slug: 'fantasy', description: 'Mythical swords, runes, and ancient legends.' },
    { id: 'cat_thriller', name: 'Mystery & Thriller', slug: 'thriller', description: 'Complex time-travel, conspiracies, and detective cases.' }
  ]);

  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const slug = newCatName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    setCategories([
      ...categories,
      {
        id: `cat_${Date.now()}`,
        name: newCatName.trim(),
        slug,
        description: newCatDesc.trim() || 'Curated cinematic selection.'
      }
    ]);
    setNewCatName('');
    setNewCatDesc('');
    showToast(`Added category "${newCatName}"`);
  };

  const handleDeleteCategory = (id: string) => {
    setCategories(categories.filter(c => c.id !== id));
    showToast('Category removed');
  };

  const toggleFeatured = (movie: MovieItem) => {
    const updated = { ...movie, featured: !movie.featured };
    onSaveMovie(updated);
    showToast(`"${movie.title}" featured status updated`);
  };

  const toggleTrending = (movie: MovieItem) => {
    const updated = { ...movie, trending: !movie.trending };
    onSaveMovie(updated);
    showToast(`"${movie.title}" trending status updated`);
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div>
        <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <Compass className="w-6 h-6 text-pink-400" />
          <span>Categories & Homepage Curations</span>
        </h2>
        <p className="text-xs text-slate-300">
          Organize public browsing categories, trending carousels, and spotlighted hero placements
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Categories Manager */}
        <div className="lg:col-span-2 p-6 rounded-3xl bg-[#14060c] border border-red-500/20 flex flex-col gap-6">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-pink-400" />
            <span>Active Public Categories</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {categories.map(cat => {
              const count = movies.filter(m => (m.genres || []).some(g => g.toLowerCase().includes(cat.slug))).length;
              return (
                <div key={cat.id} className="p-4 rounded-2xl bg-white/5 border border-red-500/15 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-white text-sm">{cat.name}</h4>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">{cat.description}</p>
                    </div>
                    <button
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-red-600/20 text-slate-300 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-red-500/15 text-[11px] text-pink-300 font-mono">
                    <span>Slug: /{cat.slug}</span>
                    <span>{count} titles mapped</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add Category Form */}
          <form onSubmit={handleAddCategory} className="p-4 rounded-2xl bg-[#090205] border border-red-500/20 flex flex-col gap-3">
            <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Add New Category</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Category Name (e.g. Anime Classics)"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="bg-[#14060c] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
              />
              <input
                type="text"
                placeholder="Description"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                className="bg-[#14060c] border border-red-500/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#e11d48]"
              />
            </div>
            <button
              type="submit"
              className="self-end px-5 py-2 rounded-xl cine-btn-primary text-white font-bold text-xs flex items-center gap-2"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Category</span>
            </button>
          </form>
        </div>

        {/* Featured / Trending Quick Toggles */}
        <div className="p-6 rounded-3xl bg-[#14060c] border border-red-500/20 flex flex-col gap-5">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <span>Homepage Section Placement</span>
          </h3>
          <p className="text-xs text-slate-300">
            Quickly toggle which items appear on the homepage's top banners and trending carousel:
          </p>

          <div className="flex flex-col gap-3 overflow-y-auto max-h-[500px] pr-1">
            {movies.map(movie => (
              <div key={movie.id} className="p-3 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 truncate">
                  {movie.posterUrl ? (
                    <img src={movie.posterUrl} alt={movie.title} className="w-8 h-10 rounded object-cover shrink-0" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-8 h-10 rounded bg-slate-900 border border-white/10 flex items-center justify-center shrink-0 text-[10px] text-slate-500">
                      —
                    </div>
                  )}
                  <span className="text-xs font-bold text-white truncate">{movie.title}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleFeatured(movie)}
                    title="Toggle Featured"
                    className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${movie.featured ? 'bg-gradient-to-r from-[#dc143c] to-[#ff2e88] text-white' : 'bg-white/5 text-slate-300 hover:text-white'}`}
                  >
                    Featured
                  </button>
                  <button
                    onClick={() => toggleTrending(movie)}
                    title="Toggle Trending"
                    className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${movie.trending ? 'bg-[#ff2e88] text-white' : 'bg-white/5 text-slate-300 hover:text-white'}`}
                  >
                    Trending
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
};
