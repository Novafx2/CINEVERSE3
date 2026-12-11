import React, { useMemo, useState } from 'react';
import { Compass, Globe, ArrowRight, Film, Play, Flame, Radio } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { MovieRow } from './MovieRow';
import { genresList, languagesList } from '../data/mockMovies';
import { isPublishedContent } from '../services/searchService';
import { getGenrePath } from '../data/seoKeywords';
import { useCountryPreference } from '../utils/countryPreference';
import { getAllCountries } from '../data/worldwideCountries';
import { useAuth } from '../context/AuthContext';
import { getOptimizedImageUrl } from '../utils/seoImage';
import { CountrySelectorModal } from './CountrySelectorModal';
import { CountryFlag } from './CountryFlag';

interface DiscoverySectionsProps {
  movies: MovieItem[];
  continueWatchingMovies?: MovieItem[];
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  onFilterByGenre: (genre: string) => void;
  onFilterByLanguage: (language: string) => void;
  onNavigatePath?: (path: string) => void;
  onNavigateToCountry?: (slug: string) => void;
  onNavigateToWorldCinema?: () => void;
}

function matchesGenreKeywords(item: MovieItem, keywords: string[]): boolean {
  const genres = (item.genres || []).map(g => g.trim().toLowerCase());
  return keywords.some(kw => genres.some(g => g.includes(kw)));
}

export const DiscoverySections: React.FC<DiscoverySectionsProps> = ({
  movies,
  continueWatchingMovies = [],
  onSelect,
  onPlay,
  onFilterByGenre,
  onFilterByLanguage,
  onNavigatePath,
  onNavigateToCountry,
  onNavigateToWorldCinema
}) => {
  const { selectedCountry } = useCountryPreference();
  const { getProgress } = useAuth();
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [failedContinueIds, setFailedContinueIds] = useState<Record<string, boolean>>({});
  const allCountries = useMemo(() => getAllCountries(), []);
  const published = useMemo(() => movies.filter(isPublishedContent), [movies]);

  const publishedMovies = useMemo(
    () => published.filter(m => m.type === 'movie'),
    [published]
  );

  const publishedSeries = useMemo(
    () => published.filter(m => m.type === 'tv'),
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

  const actionMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['action'])),
    [publishedMovies]
  );
  const horrorMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['horror'])),
    [publishedMovies]
  );
  const comedyMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['comedy', 'rom-com'])),
    [publishedMovies]
  );
  const thrillerMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['thriller', 'mystery', 'crime'])),
    [publishedMovies]
  );
  const romanceMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['romance', 'romantic'])),
    [publishedMovies]
  );
  const sciFiMovies = useMemo(
    () => publishedMovies.filter(m => matchesGenreKeywords(m, ['sci-fi', 'science fiction', 'cyberpunk', 'space'])),
    [publishedMovies]
  );

  const editorsPicks = useMemo(() => {
    return [...published]
      .filter(m => m.featured || m.heroFeatured || (m.imdbRating || 0) >= 8.7)
      .sort((a, b) => (b.imdbRating || 0) - (a.imdbRating || 0));
  }, [published]);

  const popularTvSeries = useMemo(() => {
    return [...publishedSeries].sort((a, b) => {
      const popDiff = (b.popularity || 0) - (a.popularity || 0);
      if (popDiff !== 0) return popDiff;
      return (b.imdbRating || 0) - (a.imdbRating || 0);
    });
  }, [publishedSeries]);

  const latestTvSeries = useMemo(() => {
    return [...publishedSeries].sort((a, b) => {
      if ((b.releaseYear || 0) !== (a.releaseYear || 0)) {
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      }
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
  }, [publishedSeries]);

  const webSeriesTitles = useMemo(() => {
    const tagged = publishedSeries.filter((item) => {
      const text = `${(item.genres || []).join(' ')} ${item.filmIndustry || ''} ${item.synopsis || ''}`.toLowerCase();
      return text.includes('web') || text.includes('drama') || text.includes('thriller') || text.includes('original');
    });
    return tagged.length > 0 ? tagged : latestTvSeries;
  }, [publishedSeries, latestTvSeries]);

  const animeTitles = useMemo(() => {
    return published.filter((item) => {
      const genresText = (item.genres || []).join(' ').toLowerCase();
      const lang = `${item.language || ''} ${item.originalLanguage || ''}`.toLowerCase();
      return (
        genresText.includes('anime') ||
        genresText.includes('animation') ||
        item.countryOfOrigin === 'JP' ||
        lang.includes('japanese')
      );
    });
  }, [published]);

  const hindiAndUrduTitles = useMemo(() => {
    return published.filter(item => {
      const lang = `${item.language || ''} ${item.originalLanguage || ''}`.toLowerCase();
      return lang.includes('hindi') || lang.includes('urdu') || lang.includes('punjabi');
    });
  }, [published]);

  // Personalized country titles based on visitor selection
  const personalizedCountryTitles = useMemo(() => {
    if (!selectedCountry) return [];
    const code = selectedCountry.code.toUpperCase();
    return published.filter(m =>
      (m.countryOfOrigin && m.countryOfOrigin.toUpperCase() === code) ||
      (m.filmIndustry && selectedCountry.industryAliases.some(a => m.filmIndustry?.toLowerCase().includes(a.toLowerCase()))) ||
      (m.language && m.language.toLowerCase() === selectedCountry.primaryLanguage.toLowerCase())
    );
  }, [published, selectedCountry]);

  const frenchCinemaTitles = useMemo(() => {
    return published.filter(m => m.countryOfOrigin === 'FR' || (m.language || '').toLowerCase() === 'french');
  }, [published]);

  const koreanCinemaTitles = useMemo(() => {
    return published.filter(m => m.countryOfOrigin === 'KR' || (m.language || '').toLowerCase() === 'korean');
  }, [published]);

  const japaneseAnimeTitles = useMemo(() => {
    return published.filter(m => m.countryOfOrigin === 'JP' || (m.language || '').toLowerCase() === 'japanese');
  }, [published]);

  const turkishTitles = useMemo(() => {
    return published.filter(m => m.countryOfOrigin === 'TR' || (m.language || '').toLowerCase() === 'turkish');
  }, [published]);

  const publicDomainStreams = useMemo(() => {
    return published.filter(m => m.isPublicDomain && m.hasStreamingSource);
  }, [published]);

  const europeanTitles = useMemo(() => {
    return published.filter(m => ['ES', 'DE', 'IT'].includes(m.countryOfOrigin || ''));
  }, [published]);

  const activeGenres = useMemo(() => {
    const set = new Set(genresList.filter(g => g !== 'All'));
    published.forEach(item => (item.genres || []).forEach(g => set.add(g)));
    return Array.from(set).slice(0, 10);
  }, [published]);

  const activeLanguages = useMemo(() => {
    const set = new Set(languagesList.filter(l => l !== 'All'));
    published.forEach(item => {
      if (item.language) set.add(item.language);
    });
    return Array.from(set).slice(0, 8);
  }, [published]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string, fallback?: () => void) => {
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

  return (
    <div className="flex flex-col gap-1 relative z-20">
      {/* SECTION 3: EXPLORE WORLDWIDE CINEMA BY COUNTRY (Glassmorphism Panel directly below Hero Banner) */}
      <section
        aria-label="Explore Worldwide Cinema by Country"
        className="px-3 sm:px-6 md:px-12 -mt-6 sm:-mt-8 pb-2 max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full relative z-20"
      >
        <div className="cv-neon-country-frame rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 relative overflow-hidden">
          {/* Subtle Blue / Purple / Red Ambient Glows matching approved reference */}
          <div className="pointer-events-none absolute -top-20 left-8 w-64 h-40 rounded-full bg-[#E50935]/18 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-[#3B82F6]/20 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-20 right-10 w-64 h-40 rounded-full bg-[#8B5CF6]/20 blur-3xl" aria-hidden="true" />

          <div className="flex items-center justify-between gap-2.5 sm:gap-3 mb-3 relative z-10">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#3B82F6]/30 to-[#8B5CF6]/30 border border-[#3B82F6]/45 flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4 text-white" />
              </span>
              <h2 className="text-[11.5px] sm:text-[15px] font-extrabold uppercase tracking-wider text-white leading-snug truncate">
                <span className="sm:hidden">
                  EXPLORE <span className="text-[#E50935]">WORLDWIDE</span> CINEMA
                </span>
                <span className="hidden sm:inline">
                  EXPLORE <span className="text-[#E50935]">WORLDWIDE</span> CINEMA BY COUNTRY
                </span>
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onNavigateToWorldCinema ? onNavigateToWorldCinema() : navigateTo('/world-cinema')
                }
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold text-sky-100 bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 transition-colors shrink-0"
              >
                <Radio className="w-3.5 h-3.5 text-sky-300" />
                <span>Country TV</span>
              </button>
              <button
                type="button"
                onClick={() => setCountryModalOpen(true)}
                className="cv-see-all-pill inline-flex items-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold text-white shrink-0"
              >
                <span>View All</span>
                <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-stretch gap-2 overflow-x-auto scrollbar-none pb-0.5 relative z-10 snap-x snap-mandatory">
            {allCountries.map((c) => {
              const isSelected = selectedCountry?.code === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() =>
                    onNavigateToCountry ? onNavigateToCountry(c.slug) : navigateTo(`/country/${c.slug}`)
                  }
                  title={`Explore ${c.name} Cinema (${c.filmIndustry})`}
                  className={`snap-start shrink-0 w-[132px] sm:w-[152px] md:w-[164px] xl:w-[calc((100%-7*0.5rem)/8)] px-2.5 py-2 rounded-xl border transition-all text-left flex items-center gap-2 group backdrop-blur-md ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#E50935]/20 to-[#8B5CF6]/15 border-[#E50935]/80 shadow-[0_6px_18px_-6px_rgba(229,9,53,0.65)]'
                      : 'bg-[#0D1020]/70 hover:bg-[#171A30]/90 border-white/[0.14] hover:border-[#3B82F6]/65 hover:shadow-[0_6px_18px_-8px_rgba(59,130,246,0.5)]'
                  }`}
                >
                  <CountryFlag
                    code={c.code}
                    name={c.name}
                    className="w-7 h-5 rounded-[3px] shrink-0 overflow-hidden shadow ring-1 ring-white/25"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-bold tracking-tight text-white group-hover:text-white transition-colors truncate">
                      {c.name}
                    </div>
                    <div className="text-[10.5px] text-white/65 truncate">
                      {c.primaryLanguage}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 4: CONTINUE WATCHING (Immediately below Country section) */}
      {continueWatchingMovies.length > 0 && (
        <section aria-label="Continue Watching" className="w-full py-3.5 sm:py-4 px-3 sm:px-6 md:px-12 max-w-[1440px] 2xl:max-w-[1600px] mx-auto relative">
          <div className="flex items-center justify-between gap-3 mb-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-full bg-[#E50935] flex items-center justify-center shadow-[0_2px_12px_rgba(229,9,53,0.6)] shrink-0">
                <Play className="w-3 h-3 fill-white text-white ml-0.5" />
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate">
                Continue Watching
              </h2>
            </div>

            <button
              type="button"
              onClick={() => navigateTo('/watchlist')}
              className="cv-see-all-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white shrink-0"
            >
              <span>See All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-stretch gap-3.5 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory scroll-smooth">
            {continueWatchingMovies.map((item) => {
              const progressItem = getProgress(item.id);
              const percent = progressItem && progressItem.duration > 0
                ? Math.min(100, Math.max(1, Math.round((progressItem.position / progressItem.duration) * 100)))
                : 0;
              const thumbUrl = item.backdropUrl || item.posterUrl || '';
              const primaryGenre = item.genres?.[0] || (item.type === 'tv' ? 'Series' : 'Movie');

              return (
                <article
                  key={item.id}
                  onClick={() => onPlay(item)}
                  className="snap-start shrink-0 w-[305px] sm:w-[375px] rounded-xl bg-[#0B0C16]/90 backdrop-blur-xl border border-[#3B82F6]/25 hover:border-[#E50935]/70 p-2 flex items-center gap-3.5 cursor-pointer group transition-all shadow-[0_10px_28px_-12px_rgba(0,0,0,0.9),0_0_20px_-10px_rgba(59,130,246,0.3)]"
                >
                  <div className="relative w-32 sm:w-36 aspect-video rounded-lg overflow-hidden bg-[#19151B] shrink-0">
                    {thumbUrl && !failedContinueIds[item.id] ? (
                      <img
                        src={getOptimizedImageUrl(thumbUrl, 400)}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setFailedContinueIds(prev => ({ ...prev, [item.id]: true }))}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1B1320] to-[#0D0A10]">
                        <Film className="w-6 h-6 text-[#E50935]" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <span className="w-8 h-8 rounded-full bg-black/55 group-hover:bg-[#E50935] border border-white/75 flex items-center justify-center transition-colors">
                        <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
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
                        className="text-left w-full text-sm font-bold text-white group-hover:text-[#F04478] transition-colors truncate block"
                      >
                        {item.title}
                      </button>
                      <div className="text-xs text-white/60 mt-0.5 truncate">
                        {item.releaseYear} • {primaryGenre}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 mt-2">
                      <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#E50935]"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-white/85 tabular-nums shrink-0">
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

      {/* SECTION 5: TRENDING NOW (Immediately below Continue Watching) */}
      <MovieRow
        title="Trending Now"
        icon={
          <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#E50935] to-[#8B5CF6] flex items-center justify-center shadow-[0_2px_12px_rgba(229,9,53,0.55)]">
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

      {/* Mobile-First Curated Carousel Sequence (< lg ONLY; Desktop retains exact original order below) */}
      <div className="lg:hidden flex flex-col gap-0.5">
        <MovieRow
          title="Popular Movies"
          movies={popularMovies}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/movies"
          onViewAll={() => navigateTo('/movies')}
        />
        <MovieRow
          title="Latest Movies"
          movies={newReleases}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/collections/latest-releases"
          onViewAll={() => navigateTo('/collections/latest-releases')}
        />
        <MovieRow
          title="TV Series"
          movies={popularTvSeries}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/tv-series"
          onViewAll={() => navigateTo('/tv-series')}
        />
        {webSeriesTitles.length > 0 && (
          <MovieRow
            title="Web Series"
            movies={webSeriesTitles}
            onSelect={onSelect}
            onPlay={onPlay}
            viewAllHref="/tv-series?view=web-series"
            onViewAll={() => navigateTo('/tv-series?view=web-series')}
          />
        )}
        {animeTitles.length > 0 && (
          <MovieRow
            title="Anime"
            movies={animeTitles}
            onSelect={onSelect}
            onPlay={onPlay}
            viewAllHref="/country/japan"
            onViewAll={() =>
              onNavigateToCountry ? onNavigateToCountry('japan') : navigateTo('/country/japan')
            }
          />
        )}
      </div>

      {/* Personalized Country Row (Rendered below Trending Now to keep strict homepage section order) */}
      {selectedCountry && personalizedCountryTitles.length > 0 && (
        <div className="relative pt-2">
          <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-3 sm:px-6 md:px-12 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-red-400 bg-red-950/50 border border-red-500/30 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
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
              onNavigateToCountry ? onNavigateToCountry(selectedCountry.slug) : navigateTo(`/country/${selectedCountry.slug}`)
            }
          />
        </div>
      )}

      {/* Korean Cinema & K-Drama Row */}
      {koreanCinemaTitles.length > 0 && (
        <MovieRow
          title="K-Drama & Korean Cinema (Hallyu Wave)"
          movies={koreanCinemaTitles}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/country/south-korea"
          onViewAll={() => onNavigateToCountry ? onNavigateToCountry('south-korea') : navigateTo('/country/south-korea')}
        />
      )}

      {/* Japanese Cinema & Anime Row (Desktop — covered under Anime on mobile) */}
      {japaneseAnimeTitles.length > 0 && (
        <div className="hidden lg:block">
          <MovieRow
            title="Japanese Cinema & Anime Masterworks"
            movies={japaneseAnimeTitles}
            onSelect={onSelect}
            onPlay={onPlay}
            viewAllHref="/country/japan"
            onViewAll={() => onNavigateToCountry ? onNavigateToCountry('japan') : navigateTo('/country/japan')}
          />
        </div>
      )}

      {/* French Cinema Row */}
      {frenchCinemaTitles.length > 0 && (
        <MovieRow
          title="French Cinema & Auteur Classics"
          movies={frenchCinemaTitles}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/country/france"
          onViewAll={() => onNavigateToCountry ? onNavigateToCountry('france') : navigateTo('/country/france')}
        />
      )}

      {/* Turkish Dizi Row */}
      {turkishTitles.length > 0 && (
        <MovieRow
          title="Turkish Dizi & Historical Sagas"
          movies={turkishTitles}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/country/turkey"
          onViewAll={() => onNavigateToCountry ? onNavigateToCountry('turkey') : navigateTo('/country/turkey')}
        />
      )}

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

      {/* European Thrillers & Mystery Row */}
      {europeanTitles.length > 0 && (
        <MovieRow
          title="European Cinema (Spain, Germany, Italy)"
          movies={europeanTitles}
          onSelect={onSelect}
          onPlay={onPlay}
        />
      )}

      {hindiAndUrduTitles.length > 0 && (
        <MovieRow
          title="Hindi & Urdu Cinema"
          movies={hindiAndUrduTitles}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/search?lang=Hindi"
          onViewAll={() => onFilterByLanguage('Hindi')}
        />
      )}

      <div className="hidden lg:block">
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
      </div>

      <MovieRow
        title="Action Movies"
        movies={actionMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Action')}
        onViewAll={() => navigateTo(getGenrePath('Action'))}
      />

      <MovieRow
        title="Horror Movies"
        movies={horrorMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Horror')}
        onViewAll={() => navigateTo(getGenrePath('Horror'))}
      />

      <MovieRow
        title="Comedy Movies"
        movies={comedyMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Comedy')}
        onViewAll={() => navigateTo(getGenrePath('Comedy'))}
      />

      <MovieRow
        title="Thriller Movies"
        movies={thrillerMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Thriller')}
        onViewAll={() => navigateTo(getGenrePath('Thriller'))}
      />

      <MovieRow
        title="Romance Movies"
        movies={romanceMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Romance')}
        onViewAll={() => navigateTo(getGenrePath('Romance'))}
      />

      <MovieRow
        title="Sci-Fi Movies"
        movies={sciFiMovies}
        onSelect={onSelect}
        onPlay={onPlay}
        viewAllHref={getGenrePath('Sci-Fi')}
        onViewAll={() => navigateTo(getGenrePath('Sci-Fi'))}
      />

      <MovieRow
        title="Editor's Picks"
        movies={editorsPicks}
        onSelect={onSelect}
        onPlay={onPlay}
      />

      {/* Browse by Genre Grid */}
      <section className="py-6 sm:py-8 px-4 sm:px-6 md:px-12 max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 sm:h-7 rounded-full bg-[#E50935]" />
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2.5 tracking-tight">
              <Compass className="w-5 h-5 text-[#E50935]" />
              <span>Browse by Genre</span>
            </h2>
          </div>
          <a
            href="/categories"
            onClick={(e) => handleNavClick(e, '/categories')}
            className="text-xs text-[#F04478] hover:text-white font-semibold flex items-center gap-1 transition-colors"
          >
            <span>All Genres</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 sm:gap-4">
          {activeGenres.map(genre => {
            const count = published.filter(m => (m.genres || []).includes(genre)).length;
            const genreHref = getGenrePath(genre);
            return (
              <a
                key={genre}
                href={genreHref}
                onClick={(e) => handleNavClick(e, genreHref, () => onFilterByGenre(genre))}
                className="cine-card-glass group p-4 rounded-2xl text-left flex flex-col justify-between h-24 hover:scale-[1.02]"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-[11px] font-mono text-[#B8B4BC] group-hover:text-[#F04478] transition-colors">
                    {count} {count === 1 ? 'title' : 'titles'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#B8B4BC] group-hover:text-[#E50935] group-hover:translate-x-0.5 transition-all" />
                </div>
                <span className="font-cinema text-xl uppercase tracking-wide text-white transition-colors">
                  {genre}
                </span>
              </a>
            );
          })}
        </div>
      </section>

      <div className="hidden lg:block">
        <MovieRow
          title="Popular TV Series"
          movies={popularTvSeries}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/tv-series"
          onViewAll={() => navigateTo('/tv-series')}
        />

        <MovieRow
          title="Latest TV Series"
          movies={latestTvSeries}
          onSelect={onSelect}
          onPlay={onPlay}
          viewAllHref="/tv-series"
          onViewAll={() => navigateTo('/tv-series')}
        />
      </div>

      {/* Browse by Language */}
      <section className="py-6 px-4 sm:px-6 md:px-12 max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-6 sm:h-7 rounded-full bg-[#E50935]" />
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2.5 tracking-tight">
              <Globe className="w-5 h-5 text-[#E50935]" />
              <span>Browse by Language</span>
            </h2>
          </div>
          <span className="text-xs text-[#B8B4BC] font-mono hidden sm:inline">Global catalog</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
          {activeLanguages.map(lang => {
            const count = published.filter(m =>
              (m.language || '').toLowerCase() === lang.toLowerCase() ||
              (m.originalLanguage || '').toLowerCase() === lang.toLowerCase()
            ).length;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => onFilterByLanguage(lang)}
                className="cine-card-glass group p-4 rounded-2xl text-left flex items-center justify-between hover:scale-[1.02] min-h-[72px]"
              >
                <div className="flex flex-col">
                  <span className="font-cinema text-xl uppercase tracking-wide text-white transition-colors">
                    {lang}
                  </span>
                  <span className="text-xs text-[#B8B4BC] font-mono">
                    {count > 0 ? `${count} ${count === 1 ? 'title' : 'titles'}` : 'Filter language'}
                  </span>
                </div>
                <div className="w-8 h-8 rounded-xl bg-[#141017] border border-white/10 group-hover:bg-[#E50935]/20 group-hover:border-[#E50935]/50 flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4 text-[#B8B4BC] group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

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
