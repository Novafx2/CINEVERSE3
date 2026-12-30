import React, { useMemo, useState } from 'react';
import { ArrowRight, Film, Play, Search, Tv, X } from 'lucide-react';
import { MovieItem } from '../../types/movie';
import { useTheme } from '../../context/ThemeContext';
import { isPublishedContent } from '../../services/searchService';
import { getOptimizedImageUrl } from '../../utils/seoImage';
import { getWatchCanonicalPath } from '../../data/seoKeywords';

interface RecommendedSidebarProps {
  currentMovie: MovieItem;
  allMovies: MovieItem[];
  onWatchMovie: (movie: MovieItem) => void;
  onSeeAll: () => void;
}

export const RecommendedSidebar: React.FC<RecommendedSidebarProps> = React.memo(({
  currentMovie,
  allMovies,
  onWatchMovie,
  onSeeAll
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [filterQuery, setFilterQuery] = useState('');
  const [brokenPosters, setBrokenPosters] = useState<Record<string, boolean>>({});

  const catalogPool = useMemo(() => {
    const published = allMovies.filter(isPublishedContent);
    const source = published.length > 0 ? published : allMovies;
    return source.filter((item) => item.id !== currentMovie.id);
  }, [allMovies, currentMovie.id]);

  const rankedRecommendations = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const currentGenres = new Set(
      (currentMovie.genres || []).map((g) => g.toLowerCase())
    );
    const currentLang = (currentMovie.language || '').toLowerCase();

    const scored = catalogPool
      .filter((item) => {
        if (!q) return true;
        const haystack = [
          item.title,
          item.releaseYear,
          item.language,
          item.originalLanguage,
          ...(item.genres || []),
          item.type === 'tv' ? 'tv series show' : 'movie'
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .map((item) => {
        let score = 0;
        const genres = item.genres || [];
        for (const g of genres) {
          if (currentGenres.has(g.toLowerCase())) score += 4;
        }
        if (item.type === currentMovie.type) score += 2;
        if (currentLang && (item.language || '').toLowerCase() === currentLang) score += 2;
        if (item.trending) score += 1;
        return { item, score };
      });

    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.item).slice(0, q ? 16 : 8);
  }, [catalogPool, currentMovie, filterQuery]);

  return (
    <aside
      aria-label="Recommended Movies"
      className={`rounded-3xl p-4 sm:p-5 flex flex-col gap-4 border transition-colors ${
        isLight
          ? 'bg-white/95 border-slate-200/90 text-[#111216] shadow-[0_14px_34px_-14px_rgba(15,23,42,0.12)]'
          : 'cv-ref-glass-card border-white/20 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)]'
      }`}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(124,58,237,0.6)]">
            <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
          </span>
          <h2
            className={`text-base sm:text-lg font-black tracking-tight truncate ${
              isLight ? 'text-[#111216]' : 'text-white'
            }`}
          >
            Recommended Movies
          </h2>
        </div>

        <a
          href="/movies"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              e.preventDefault();
              onSeeAll();
            }
          }}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1 shrink-0 transition-all cursor-pointer whitespace-nowrap active:scale-95 ${
            isLight
              ? 'cv-see-all-pill'
              : 'cv-ref-glass-pill text-white/90 hover:text-white border border-white/20'
          }`}
        >
          <span>See All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Top Sidebar Search Input */}
      <div className="relative">
        <Search
          aria-hidden="true"
          className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
            isLight ? 'text-[#646874]' : 'text-white/40'
          }`}
        />
        <input
          type="text"
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          placeholder="Search recommended movies..."
          aria-label="Filter recommended movies"
          className={`w-full rounded-full pl-9 pr-9 py-2 text-xs sm:text-sm focus:outline-none ${
            isLight
              ? 'bg-[#F5F2FF] border border-[#7C3AED]/20 text-[#111216] placeholder-[#646874] focus:bg-white focus:border-[#7C3AED]'
              : 'cv-glass-input text-white placeholder-white/40'
          }`}
        />
        {filterQuery && (
          <button
            type="button"
            onClick={() => setFilterQuery('')}
            aria-label="Clear recommendations filter"
            className={`p-1 rounded-full absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer transition-colors ${
              isLight ? 'text-[#646874] hover:text-[#111216]' : 'text-white/40 hover:text-white'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Movie Cards Grid */}
      {rankedRecommendations.length === 0 ? (
        <div className="py-10 px-4 text-center flex flex-col items-center gap-2.5">
          <Film className={`w-8 h-8 ${isLight ? 'text-slate-400' : 'text-white/40'}`} />
          <p className={`text-xs sm:text-sm ${isLight ? 'text-[#565B68]' : 'text-white/50'}`}>
            No recommended titles matched &ldquo;{filterQuery}&rdquo;.
          </p>
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              className="px-3.5 py-1.5 rounded-full cv-ref-subscribe-btn text-white text-xs font-bold cursor-pointer active:scale-95 transition-transform"
            >
              Clear filter
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-2 gap-3.5">
          {rankedRecommendations.map((item) => {
            const posterSrc = getOptimizedImageUrl(item.posterUrl || item.backdropUrl, 400);
            const broken = brokenPosters[item.id];
            const primaryGenre = item.genres?.[0] || (item.type === 'tv' ? 'Series' : 'Cinema');

            return (
              <a
                key={item.id}
                href={getWatchCanonicalPath(item)}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                    e.preventDefault();
                    onWatchMovie(item);
                  }
                }}
                className={`cv-dark-surface group rounded-2xl overflow-hidden border transition-all duration-300 flex flex-col cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] active:scale-[0.98] ${
                  isLight
                    ? 'bg-[#1B1D25] border-[#2D313C] text-white shadow-[0_10px_24px_-12px_rgba(15,23,42,0.34)] hover:border-[#7C3AED]'
                    : 'border-white/15 cv-ref-glass-card-subtle hover:border-[#8B5CF6]/55 hover:shadow-[0_8px_24px_-4px_rgba(124,58,237,0.38)]'
                }`}
              >
                {/* Clean Poster Artwork (Opaque background so background texture never shows behind posters) */}
                <div className="relative aspect-[2/3] w-full bg-[#0B0C12] overflow-hidden">
                  {posterSrc && !broken ? (
                    <img
                      src={posterSrc}
                      alt={item.title}
                      width={240}
                      height={360}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBrokenPosters((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-white/40">
                      {item.type === 'tv' ? (
                        <Tv className="w-7 h-7 text-[#8B5CF6]" />
                      ) : (
                        <Film className="w-7 h-7 text-[#8B5CF6]" />
                      )}
                      <span className="text-[11px] font-semibold px-2 text-center line-clamp-2">
                        {item.title}
                      </span>
                    </div>
                  )}
                </div>

                {/* Unboxed Metadata & Action CTA */}
                <div className="p-2.5 flex flex-col gap-1.5 flex-1 justify-between">
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-white line-clamp-1 group-hover:text-[#A78BFA] transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-white/50 truncate mt-0.5">
                      {item.releaseYear || 'Featured'} · {primaryGenre}
                    </p>
                  </div>

                  <span className="mt-1 w-full py-1.5 px-2.5 rounded-full cv-ref-subscribe-btn text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-all">
                    <span>Watch</span>
                    <Play className="w-3 h-3 fill-white" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </aside>
  );
});
