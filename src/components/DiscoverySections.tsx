import React, { useMemo, useState } from 'react';
import { Compass, Globe, ArrowRight, Film, Play, Flame, Tv } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { MovieRow } from './MovieRow';
import { isPublishedContent } from '../services/searchService';
import { getGenrePath } from '../data/seoKeywords';
import { useCountryPreference } from '../utils/countryPreference';
import { getAllCountries } from '../data/worldwideCountries';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ContinueWatchingEntry } from '../services/watchProgressService';
import { getOptimizedImageUrl } from '../utils/seoImage';
import { CountrySelectorModal } from './CountrySelectorModal';
import { CountryFlag } from './CountryFlag';
import { AdsterraSlot } from './ads/AdsterraSlot';
import {
  CINEVERSE_CATEGORIES,
  getEffectiveMovieCategories,
  getMoviesForCategory,
  hasStaleSeedOrigin
} from '../utils/smartCategories';

interface DiscoverySectionsProps {
  movies: MovieItem[];
  continueWatchingMovies?: MovieItem[];
  continueWatchingEntries?: ContinueWatchingEntry[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem, seasonIdx?: number, episodeIdx?: number) => void;
  onFilterByGenre: (genre: string) => void;
  onFilterByLanguage: (language: string) => void;
  onNavigatePath?: (path: string) => void;
  onNavigateToCountry?: (slug: string) => void;
  onNavigateToWorldCinema?: () => void;
}

export const DiscoverySections: React.FC<DiscoverySectionsProps> = ({
  movies,
  continueWatchingMovies = [],
  continueWatchingEntries,
  onSelect,
  onPlay,
  onFilterByGenre,
  onFilterByLanguage,
  onNavigatePath,
  onNavigateToCountry,
  onNavigateToWorldCinema
}) => {
  const { selectedCountry } = useCountryPreference();
  const { getMovieProgress } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [failedContinueIds, setFailedContinueIds] = useState<Record<string, boolean>>({});
  const allCountries = useMemo(() => getAllCountries(), []);
  const published = useMemo(() => movies.filter(isPublishedContent), [movies]);

  const publishedMovies = useMemo(
    () => published.filter(m => m.type === 'movie'),
    [published]
  );

  const trendingNow = useMemo(() => {
    const flagged = published.filter(m => m.trending);
    return flagged.length > 0
      ? flagged
      : [...published].sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 12);
  }, [published]);

  const popularMovies = useMemo(() => {
    return [...publishedMovies].sort((a, b) => {
      const popDiff = (b.popularity || 0) - (a.popularity || 0);
      if (popDiff !== 0) return popDiff;
      return (b.imdbRating || 0) - (a.imdbRating || 0);
    });
  }, [publishedMovies]);

  const newReleases = useMemo(() => {
    return [...publishedMovies].sort((a, b) => {
      if ((b.releaseYear || 0) !== (a.releaseYear || 0)) {
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      }
      const dateCompare = (b.releaseDate || '').localeCompare(a.releaseDate || '');
      if (dateCompare !== 0) return dateCompare;
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
  }, [publishedMovies]);

  const editorsPicks = useMemo(() => {
    return [...published]
      .filter(m => m.featured || m.heroFeatured || (m.imdbRating || 0) >= 8.7)
      .sort((a, b) => (b.imdbRating || 0) - (a.imdbRating || 0));
  }, [published]);

  // Dynamic Firestore-driven category sections across all 17 canonical categories (zero empty sections, zero duplicates)
  const dynamicCategorySections = useMemo(() => {
    return CINEVERSE_CATEGORIES.map(category => {
      const items = getMoviesForCategory(published, category).sort((a, b) => {
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
        if (timeB !== timeA) return timeB - timeA;
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      });
      return { category, items };
    }).filter(section => section.items.length > 0);
  }, [published]);

  // Personalized country titles based on visitor selection (guards against stale ww-* seed country tags)
  const personalizedCountryTitles = useMemo(() => {
    if (!selectedCountry) return [];
    const code = selectedCountry.code.toUpperCase();
    return published.filter(m => {
      const stale = !(m as any).categoriesConfigured && hasStaleSeedOrigin(m);
      const langMatches =
        m.language && m.language.toLowerCase() === selectedCountry.primaryLanguage.toLowerCase();
      if (stale) return Boolean(langMatches);
      return (
        (m.countryOfOrigin && m.countryOfOrigin.toUpperCase() === code) ||
        (m.filmIndustry &&
          selectedCountry.industryAliases.some(a =>
            m.filmIndustry?.toLowerCase().includes(a.toLowerCase())
          )) ||
        Boolean(langMatches)
      );
    });
  }, [published, selectedCountry]);

  const publicDomainStreams = useMemo(() => {
    return published.filter(m => m.isPublicDomain && m.hasStreamingSource);
  }, [published]);

  const activeCategoryBrowseCards = useMemo(() => {
    const cards = new Map<string, number>();
    for (const cat of CINEVERSE_CATEGORIES) {
      const count = getMoviesForCategory(published, cat).length;
      if (count > 0) cards.set(cat, count);
    }
    for (const item of published) {
      for (const cat of getEffectiveMovieCategories(item)) {
        if (!cards.has(cat)) {
          const count = getMoviesForCategory(published, cat).length;
          if (count > 0) cards.set(cat, count);
        }
      }
    }
    return Array.from(cards.entries()).map(([name, count]) => ({ name, count }));
  }, [published]);

  const activeLanguages = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of published) {
      const rawLang = (item.language || '').trim();
      if (!rawLang) continue;
      counts.set(rawLang, (counts.get(rawLang) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));
  }, [published]);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    path: string,
    fallback?: () => void
  ) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      if (onNavigatePath) {
        onNavigatePath(path);
      } else {
        fallback?.();
      }
    }
  };

  const navigateTo = (path: string) => {
    if (onNavigatePath) onNavigatePath(path);
  };

  const languageGridColsClass =
    activeLanguages.length <= 1
      ? 'grid-cols-1'
      : activeLanguages.length === 2
        ? 'grid-cols-2'
        : activeLanguages.length === 3
          ? 'grid-cols-2 sm:grid-cols-3'
          : 'grid-cols-2 sm:grid-cols-4';

  const genreCardGridColsClass =
    activeCategoryBrowseCards.length <= 2
      ? 'grid-cols-2'
      : activeCategoryBrowseCards.length === 3
        ? 'grid-cols-2 sm:grid-cols-3'
        : activeCategoryBrowseCards.length === 4
          ? 'grid-cols-2 sm:grid-cols-4'
          : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5';

  return (
    <div className="flex flex-col gap-1 relative z-20">
      {/* SECTION 3: EXPLORE WORLDWIDE CINEMA BY COUNTRY */}
      <section
        aria-label="Explore Worldwide Cinema by Country"
        className={`w-full py-4 sm:py-5 relative z-20 ${
          isLight
            ? 'bg-[#F5F2FF]/95 border-y border-violet-200/80 shadow-[0_8px_24px_-16px_rgba(109,40,217,0.12)]'
            : 'bg-[#090810] border-t border-[#7C3AED]/65 border-b border-white/10'
        }`}
      >
        <div className="px-3.5 sm:px-6 md:px-12 max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full">
          {/* Mobile & Portrait Tablet Header (< lg): Full readable title with zero truncation */}
          <div className="flex lg:hidden items-center justify-between gap-2.5 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span aria-hidden="true" className="w-1 h-5 rounded-full bg-[#7C3AED] shrink-0" />
              <h2
                className={`text-[15.5px] sm:text-[17px] font-extrabold tracking-tight leading-tight ${
                  isLight ? 'text-[#111216]' : 'text-white'
                }`}
              >
                Explore Worldwide Cinema
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setCountryModalOpen(true)}
              aria-label="Browse all countries"
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border transition-colors cursor-pointer active:scale-95 ${
                isLight
                  ? 'bg-[#EDE9FE] border-[#7C3AED]/25 text-[#6D28D9]'
                  : 'bg-[#2E1065]/65 border-[#8B5CF6]/45 text-[#C4B5FD]'
              }`}
            >
              <Globe className="w-4 h-4" />
            </button>
          </div>

          {/* Desktop Header (lg+) — preserved intact */}
          <div className="hidden lg:flex items-center justify-between gap-3 mb-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#7C3AED] flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4 text-white" />
              </span>
              <h2
                className={`text-[15px] font-extrabold uppercase tracking-wider leading-snug truncate ${
                  isLight ? 'text-[#111216]' : 'text-white'
                }`}
              >
                EXPLORE <span className={isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'}>WORLDWIDE</span> CINEMA BY COUNTRY
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href="/world-cinema"
                onClick={(e) =>
                  handleNavClick(e, '/world-cinema', () =>
                    onNavigateToWorldCinema ? onNavigateToWorldCinema() : navigateTo('/world-cinema')
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold text-white bg-[#7C3AED] hover:bg-[#6D28D9] transition-colors shrink-0"
              >
                <Tv className="w-3.5 h-3.5 text-white" />
                <span>Country TV</span>
              </a>
              <button
                type="button"
                onClick={() => setCountryModalOpen(true)}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold border transition-colors shrink-0 ${
                  isLight
                    ? 'text-[#14151A] bg-white hover:bg-violet-50 border-violet-200 shadow-xs'
                    : 'text-white bg-[#14121D] hover:bg-[#1E1A2D] border-white/20'
                }`}
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-stretch gap-2 sm:gap-2.5 overflow-x-auto scrollbar-none pb-0.5 snap-x snap-mandatory touch-pan-x">
            {allCountries.map((c) => {
              const isSelected = selectedCountry?.code === c.code;
              const countryHref = `/country/${c.slug}`;
              return (
                <a
                  key={c.code}
                  href={countryHref}
                  onClick={(e) =>
                    handleNavClick(e, countryHref, () =>
                      onNavigateToCountry ? onNavigateToCountry(c.slug) : navigateTo(countryHref)
                    )
                  }
                  title={`Explore ${c.name} Cinema (${c.filmIndustry})`}
                  className={`snap-start shrink-0 w-[124px] sm:w-[154px] md:w-[166px] xl:w-[calc((100%-7*0.625rem)/8)] px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl border transition-colors text-left flex items-center gap-2 sm:gap-2.5 group ${
                    isLight
                      ? isSelected
                        ? 'bg-[#EDE9FE] border-[#7C3AED]'
                        : 'bg-white hover:bg-[#FAF8FF] border-slate-200/95 hover:border-[#7C3AED]/60 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.12)]'
                      : isSelected
                        ? 'bg-[#22133D] border-[#7C3AED]'
                        : 'bg-[#12101A] hover:bg-[#1A1628] border-white/15 hover:border-[#8B5CF6]/70'
                  }`}
                >
                  <CountryFlag
                    code={c.code}
                    name={c.name}
                    className={`w-6 h-4 sm:w-7 sm:h-5 rounded-[3px] shrink-0 overflow-hidden ring-1 ${
                      isLight ? 'ring-slate-300/80' : 'ring-white/20'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[11.5px] sm:text-[12px] font-bold tracking-tight truncate ${
                        isLight ? 'text-[#14151A]' : 'text-white'
                      }`}
                    >
                      {c.name}
                    </div>
                    <div
                      className={`text-[10px] sm:text-[11px] truncate ${
                        isLight
                          ? isSelected
                            ? 'text-[#6D28D9] font-medium'
                            : 'text-[#646874]'
                          : 'text-white/65'
                      }`}
                    >
                      {c.primaryLanguage}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>

          {/* Mobile & Portrait Tablet quick links row (< lg) keeping Country TV & View All accessible without crowding the heading */}
          <div className="flex lg:hidden items-center justify-between gap-2 mt-2.5">
            <a
              href="/world-cinema"
              onClick={(e) =>
                handleNavClick(e, '/world-cinema', () =>
                  onNavigateToWorldCinema ? onNavigateToWorldCinema() : navigateTo('/world-cinema')
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold text-white bg-[#7C3AED] active:scale-[0.97] transition-all shrink-0"
            >
              <Tv className="w-3 h-3 text-white" />
              <span>Country TV</span>
            </a>
            <button
              type="button"
              onClick={() => setCountryModalOpen(true)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold border active:scale-[0.97] transition-all shrink-0 cursor-pointer ${
                isLight
                  ? 'text-[#5B21B6] bg-white border-violet-200/90 shadow-xs'
                  : 'text-white/90 bg-[#14121D] border-white/15'
              }`}
            >
              <span>All Countries</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 4: CONTINUE WATCHING */}
      {(continueWatchingEntries ? continueWatchingEntries.length > 0 : continueWatchingMovies.length > 0) && (
        <section aria-label="Continue Watching" className="w-full py-3.5 sm:py-4 px-3.5 sm:px-6 md:px-12 max-w-[1440px] 2xl:max-w-[1600px] mx-auto relative">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-full bg-[#7C3AED] flex items-center justify-center shadow-[0_2px_12px_rgba(124,58,237,0.55)] shrink-0">
                <Play className="w-3 h-3 fill-white text-white ml-0.5" />
              </span>
              <h2
                className={`text-[16px] sm:text-xl font-bold tracking-tight truncate ${
                  isLight ? 'text-[#111216]' : 'text-white'
                }`}
              >
                Continue Watching
              </h2>
            </div>

            <button
              type="button"
              onClick={() => navigateTo('/watchlist')}
              className="cv-see-all-pill inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-semibold text-white shrink-0"
            >
              <span>See All</span>
              <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>

          <div className="flex items-stretch gap-3 sm:gap-3.5 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory scroll-smooth touch-pan-x">
            {(continueWatchingEntries && continueWatchingEntries.length > 0
              ? continueWatchingEntries
              : continueWatchingMovies.map(m => ({ movie: m, progress: getMovieProgress(m.id) }))
            ).map(({ movie: item, progress: resolvedProgress }) => {
              const progressItem = resolvedProgress || getMovieProgress(item.id);
              const percent = progressItem && progressItem.duration > 0
                ? Math.min(
                    100,
                    Math.max(1, progressItem.percent || Math.round((progressItem.position / progressItem.duration) * 100))
                  )
                : 0;
              // Prioritize exact movie's original poster artwork
              const thumbUrl = item.posterUrl || item.backdropUrl || '';
              const primaryGenre = item.genres?.[0] || (item.type === 'tv' ? 'Series' : 'Movie');
              const isTvProgress = progressItem?.contentType === 'tv' || item.type === 'tv';
              const resumeSeason = isTvProgress ? (progressItem?.seasonIdx ?? 0) : 0;
              const resumeEpisode = isTvProgress ? (progressItem?.episodeIdx ?? 0) : 0;
              const episodeLabel =
                isTvProgress && progressItem
                  ? ` · S${resumeSeason + 1} E${resumeEpisode + 1}`
                  : '';

              return (
                <article
                  key={item.id}
                  onClick={() => onPlay(item, resumeSeason, resumeEpisode)}
                  className={`cv-dark-surface snap-start shrink-0 w-[264px] sm:w-[340px] rounded-xl p-2.5 flex items-center gap-3 sm:gap-3.5 cursor-pointer group transition-all ${
                    isLight
                      ? 'bg-gradient-to-br from-[#23252D] to-[#171920] border border-[#2F3340] hover:border-[#7C3AED]/75 shadow-[0_14px_30px_-14px_rgba(15,23,42,0.38)]'
                      : 'bg-[#0B0C16]/90 backdrop-blur-xl border border-[#8B5CF6]/25 hover:border-[#8B5CF6]/70 shadow-[0_10px_28px_-12px_rgba(0,0,0,0.9),0_0_20px_-10px_rgba(124,58,237,0.3)]'
                  }`}
                >
                  <div className="relative w-[56px] sm:w-[64px] aspect-[2/3] rounded-lg overflow-hidden bg-[#19151B] border border-white/10 shrink-0">
                    {thumbUrl && !failedContinueIds[item.id] ? (
                      <img
                        src={getOptimizedImageUrl(thumbUrl, 320)}
                        alt={`${item.title} poster`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setFailedContinueIds(prev => ({ ...prev, [item.id]: true }))}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1B1320] to-[#0D0A10]">
                        <Film className="w-5 h-5 text-[#A78BFA]" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/25 group-hover:bg-black/15 flex items-center justify-center transition-colors">
                      <span className="w-7 h-7 rounded-full bg-black/65 group-hover:bg-[#7C3AED] border border-white/75 flex items-center justify-center transition-colors shadow-md">
                        <Play className="w-3 h-3 fill-white text-white ml-0.5" />
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch py-0.5">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(item);
                        }}
                        className="text-left w-full text-sm font-bold text-white group-hover:text-[#A78BFA] transition-colors truncate block"
                      >
                        {item.title}
                      </button>
                      <div className={`text-xs mt-1 truncate ${isLight ? 'text-[#A4A9B6]' : 'text-white/65'}`}>
                        {item.releaseYear} • {primaryGenre}{episodeLabel}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 mt-2">
                      <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#7C3AED] transition-all duration-300"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-white/90 tabular-nums shrink-0">
                        {percent}%
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 5: TRENDING NOW */}
      <MovieRow
        title="Trending Now"
        icon={
          <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#6D28D9] to-[#A855F7] flex items-center justify-center shadow-[0_2px_12px_rgba(124,58,237,0.55)]">
            <Flame className="w-3.5 h-3.5 text-white fill-white" />
          </span>
        }
        movies={trendingNow}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/trending"
        onViewAll={() => navigateTo('/trending')}
        seeAllLabel="See All"
      />

      {/* Adsterra: Mobile 320x50 & Wide Desktop 728x90 (mutually exclusive, default OFF) */}
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full px-3 sm:px-6 md:px-12">
        <AdsterraSlot unitId="banner_320x50" visibilityClassName="flex md:hidden" className="my-2" />
        <AdsterraSlot unitId="banner_728x90" visibilityClassName="hidden lg:flex" className="my-3" />
      </div>

      {/* Personalized Country Row */}
      {selectedCountry && personalizedCountryTitles.length > 0 && (
        <div className="relative pt-2">
          <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-3 sm:px-6 md:px-12 mb-1">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 border ${
                isLight
                  ? 'text-[#6D28D9] bg-[#EDE9FE] border-[#7C3AED]/30'
                  : 'text-[#C4B5FD] bg-[#2E1065]/55 border-[#8B5CF6]/35'
              }`}
            >
              <CountryFlag code={selectedCountry.code} name={selectedCountry.name} className="w-4 h-3 rounded-[2px] overflow-hidden" />
              <span>Personalized for {selectedCountry.name}</span>
            </span>
          </div>
          <MovieRow
            title={`${selectedCountry.name} Cinema & Television`}
            movies={personalizedCountryTitles}
            onSelect={onSelect}
            onPlay={onPlay}
            viewAllHref={`/country/${selectedCountry.slug}`}
            onViewAll={() =>
              onNavigateToCountry
                ? onNavigateToCountry(selectedCountry.slug)
                : navigateTo(`/country/${selectedCountry.slug}`)
            }
          />
        </div>
      )}

      {/* Popular & Latest Releases */}
      <MovieRow
        title="Popular Movies"
        movies={popularMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/movies"
        onViewAll={() => navigateTo('/movies')}
      />

      <MovieRow
        title="New Releases"
        movies={newReleases}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/collections/latest-releases"
        onViewAll={() => navigateTo('/collections/latest-releases')}
      />

      {/* Adsterra: Responsive Native Banner (default OFF) */}
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full px-3 sm:px-6 md:px-12">
        <AdsterraSlot unitId="native_banner" className="my-3" />
      </div>

      {/* Dynamic Smart Category Sections (all 17 categories, empty sections automatically hidden) */}
      {dynamicCategorySections.map(({ category, items }) => {
        const categoryPath = getGenrePath(category);
        return (
          <MovieRow
            key={category}
            title={category}
            movies={items}
            onSelect={onSelect}
            onPlay={onPlay}
            viewAllHref={categoryPath}
            onViewAll={() => navigateTo(categoryPath)}
          />
        );
      })}

      {/* Public Domain & Open Video Archive Stream Row */}
      {publicDomainStreams.length > 0 && (
        <MovieRow
          title="Public Domain Video Archive (Direct Play)"
          movies={publicDomainStreams}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/collections/public-domain-classics"
          onViewAll={() => navigateTo('/collections/public-domain-classics')}
        />
      )}

      <MovieRow
        title="Editor's Picks"
        movies={editorsPicks}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref="/movies"
        onViewAll={() => navigateTo('/movies')}
      />

      {/* Adsterra: Desktop 468x60 Banner (default OFF) */}
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full px-3 sm:px-6 md:px-12">
        <AdsterraSlot unitId="banner_468x60" visibilityClassName="hidden md:flex" className="my-3" />
      </div>

      {/* Browse by Category Grid (Only categories with > 0 titles) */}
      {activeCategoryBrowseCards.length > 0 && (
        <section className="py-6 sm:py-8 px-4 sm:px-6 md:px-12 max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-1.5 h-6 sm:h-7 rounded-full bg-[#7C3AED]" />
              <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2.5 tracking-tight">
                <Compass className="w-5 h-5 text-[#7C3AED]" />
                <span>Browse by Category</span>
              </h2>
            </div>
            <a
              href="/categories"
              onClick={(e) => handleNavClick(e, '/categories')}
              className={`text-xs font-semibold flex items-center gap-1 transition-colors ${
                isLight ? 'text-[#6D28D9] hover:text-[#111216]' : 'text-[#A78BFA] hover:text-white'
              }`}
            >
              <span>All Categories</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className={`grid ${genreCardGridColsClass} gap-3 sm:gap-4`}>
            {activeCategoryBrowseCards.map(({ name, count }) => {
              const genreHref = getGenrePath(name);
              return (
                <a
                  key={name}
                  href={genreHref}
                  onClick={(e) => handleNavClick(e, genreHref, () => onFilterByGenre(name))}
                  className="cine-card-glass group p-4 rounded-2xl text-left flex flex-col justify-between h-24 hover:scale-[1.02]"
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-[11px] font-mono text-[#B8B4BC] group-hover:text-[#7C3AED] dark:group-hover:text-[#A78BFA] transition-colors">
                      {count} {count === 1 ? 'title' : 'titles'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#B8B4BC] group-hover:text-[#7C3AED] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <span className="font-cinema text-lg sm:text-xl uppercase tracking-wide text-white transition-colors truncate">
                    {name}
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Browse by Language (Only languages with > 0 titles) */}
      {activeLanguages.length > 0 && (
        <section className="py-6 px-4 sm:px-6 md:px-12 max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-1.5 h-6 sm:h-7 rounded-full bg-[#7C3AED]" />
              <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2.5 tracking-tight">
                <Globe className="w-5 h-5 text-[#7C3AED]" />
                <span>Browse by Language</span>
              </h2>
            </div>
            <span className="text-xs text-[#B8B4BC] font-mono hidden sm:inline">Live catalog</span>
          </div>

          <div className={`grid ${languageGridColsClass} gap-3.5 sm:gap-4`}>
            {activeLanguages.map(({ name, count }) => (
              <button
                key={name}
                type="button"
                onClick={() => onFilterByLanguage(name)}
                className="cine-card-glass group p-4 rounded-2xl text-left flex items-center justify-between hover:scale-[1.02] min-h-[72px]"
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-cinema text-xl uppercase tracking-wide text-white transition-colors truncate">
                    {name}
                  </span>
                  <span className="text-xs text-[#B8B4BC] font-mono">
                    {count} {count === 1 ? 'title' : 'titles'}
                  </span>
                </div>
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                    isLight
                      ? 'bg-violet-50 border-violet-200 group-hover:bg-[#7C3AED] group-hover:border-[#7C3AED]'
                      : 'bg-[#141017] border-white/10 group-hover:bg-[#7C3AED]/20 group-hover:border-[#7C3AED]/50'
                  }`}
                >
                  <ArrowRight
                    className={`w-4 h-4 group-hover:translate-x-0.5 transition-all ${
                      isLight
                        ? 'text-[#565B68] group-hover:text-white'
                        : 'text-[#B8B4BC] group-hover:text-white'
                    }`}
                  />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Country Selector Modal triggered by View All button */}
      <CountrySelectorModal
        isOpen={countryModalOpen}
        onClose={() => setCountryModalOpen(false)}
        onNavigateToCountry={onNavigateToCountry}
        onNavigateToWorldCinema={
          onNavigateToWorldCinema ? onNavigateToWorldCinema : () => navigateTo('/world-cinema')
        }
      />
    </div>
  );
};
