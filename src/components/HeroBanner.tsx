import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Info, Star, Bookmark, Check, ChevronLeft, ChevronRight, Film } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useAuth } from '../context/AuthContext';
import { getDescriptivePosterAlt, getOptimizedImageUrl } from '../utils/seoImage';

interface HeroBannerProps {
  movie: MovieItem;
  movies?: MovieItem[];
  onPlay: (movie: MovieItem) => void;
  onDetails: (movie: MovieItem) => void;
}

const AUTO_SLIDE_MS = 6000;
const MAX_HERO_SLIDES = 8;

function getTimestampValue(value?: string): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function hasValidPoster(item?: MovieItem | null): item is MovieItem {
  return Boolean(item && typeof item.posterUrl === 'string' && item.posterUrl.trim().length > 0);
}

function isPublishedItem(item: MovieItem): boolean {
  return (
    item.status !== 'draft' &&
    item.status !== 'archived' &&
    item.publishingStatus !== 'draft' &&
    item.publishingStatus !== 'archived'
  );
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  movie,
  movies = [],
  onPlay,
  onDetails
}) => {
  const { isInWatchlist, toggleWatchlist } = useAuth();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [failedPosters, setFailedPosters] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const heroPool = useMemo(() => {
    const sourceList = movies.length > 0 ? movies : [movie];
    const seenIds = new Set<string>();
    const eligible: MovieItem[] = [];

    for (const item of sourceList) {
      if (!item || seenIds.has(item.id)) continue;
      if (!isPublishedItem(item) || !hasValidPoster(item)) continue;
      seenIds.add(item.id);
      eligible.push(item);
    }

    if (eligible.length === 0 && hasValidPoster(movie)) {
      return [movie];
    }

    const getTier = (item: MovieItem): number => {
      const url = item.posterUrl.trim();
      const isCloudinary = url.includes('res.cloudinary.com');
      const isLocalPoster = url.startsWith('/src/') || url.startsWith('/');
      let tier = 0;
      if (item.heroFeatured) tier += 4000;
      if (isCloudinary) tier += 3000;
      else if (isLocalPoster) tier += 2000;
      if (item.type === 'movie') tier += 500;
      if (item.featured) tier += 250;
      if (item.trending) tier += 100;
      return tier;
    };

    const sorted = [...eligible].sort((a, b) => {
      const tierDiff = getTier(b) - getTier(a);
      if (tierDiff !== 0) return tierDiff;
      const freshDiff =
        Math.max(getTimestampValue(b.updatedAt), getTimestampValue(b.createdAt)) -
        Math.max(getTimestampValue(a.updatedAt), getTimestampValue(a.createdAt));
      if (freshDiff !== 0) return freshDiff;
      return (b.popularity || 0) - (a.popularity || 0);
    });
    return sorted.slice(0, MAX_HERO_SLIDES);
  }, [movies, movie]);

  useEffect(() => {
    if (heroPool.length > 0 && activeIndex >= heroPool.length) {
      setActiveIndex(0);
    }
  }, [heroPool.length, activeIndex]);

  const handleNext = useCallback(() => {
    if (heroPool.length <= 1) return;
    setActiveIndex(prev => (prev + 1) % heroPool.length);
  }, [heroPool.length]);

  const handlePrev = useCallback(() => {
    if (heroPool.length <= 1) return;
    setActiveIndex(prev => (prev - 1 + heroPool.length) % heroPool.length);
  }, [heroPool.length]);

  useEffect(() => {
    if (heroPool.length <= 1 || isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex(prev => (prev + 1) % heroPool.length);
    }, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [heroPool.length, isPaused, prefersReducedMotion]);

  const activeMovie = heroPool[activeIndex] || movie;
  const total = heroPool.length;
  const leftMovie = total >= 3 ? heroPool[(activeIndex - 1 + total) % total] : total === 2 ? heroPool[(activeIndex + 1) % 2] : null;
  const rightMovie = total >= 3 ? heroPool[(activeIndex + 1) % total] : null;

  const saved = isInWatchlist(activeMovie.id);
  const hasStream = Boolean(
    activeMovie.hasStreamingSource ||
    activeMovie.streamUrl ||
    (activeMovie.videoSources && activeMovie.videoSources.length > 0)
  );

  const handlePosterError = (id: string) => {
    setFailedPosters(prev => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX === 'number') {
      const delta = endX - touchStartX.current;
      if (delta > 48) handlePrev();
      else if (delta < -48) handleNext();
    }
    touchStartX.current = null;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    }
  };

  const renderPosterArtwork = (item: MovieItem, width: number, eager = false) => {
    const isBroken = failedPosters[item.id] || !item.posterUrl;
    if (isBroken) {
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#19151B] via-[#141017] to-[#09090D] flex flex-col items-center justify-center p-4 text-center gap-3">
          <Film className="w-10 h-10 text-[#E50935]" />
          <span className="font-cinema text-xl sm:text-2xl uppercase tracking-wide text-white line-clamp-2">
            {item.title}
          </span>
          <span className="text-xs text-[#B8B4BC]">{item.releaseYear}</span>
        </div>
      );
    }

    return (
      <img
        src={getOptimizedImageUrl(item.posterUrl, width)}
        alt={getDescriptivePosterAlt(item)}
        width={width}
        height={Math.round(width * 1.5)}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => handlePosterError(item.id)}
        className="w-full h-full object-cover object-center select-none pointer-events-none"
      />
    );
  };

  return (
    <section
      aria-label="Featured movies showcase"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full overflow-hidden bg-[#09090D] pt-5 pb-9 sm:pt-10 sm:pb-14 lg:pt-12 lg:pb-16 focus:outline-none"
      style={{
        backgroundImage: "url('/assets/aistudio/CINEVERSE_HEADER_25fa0266.png')",
        backgroundSize: 'cover',
        backgroundPosition: 'center center',
        backgroundRepeat: 'no-repeat'
      }}
    >
      {/* Subtle Dark Black Overlay with Balanced Crimson Side Glows for Poster Visibility */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        <div className="absolute inset-0 bg-[#09090D]/40" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#E50935]/25 via-[#09090D]/50 to-[#E50935]/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090D]/90 via-[#09090D]/30 to-[#09090D]/40" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col-reverse lg:grid lg:grid-cols-12 lg:items-center gap-7 lg:gap-10">
          {/* Left Column: High-Contrast Pure White Typography & Actions */}
          <div className="lg:col-span-6 flex flex-col items-start">
            <div key={activeMovie.id} className="hero-text-fade w-full flex flex-col items-start gap-3 sm:gap-4 p-5 sm:p-7 rounded-3xl bg-[#09090D]/50 backdrop-blur-md border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.8)]">
              <div className="flex items-center gap-2.5 text-[11px] sm:text-xs font-bold tracking-[0.2em] uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                <span className="text-[#F04478]">Featured Premiere</span>
                <span className="text-[#B8B4BC]/50" aria-hidden="true">·</span>
                <span className="text-[#B8B4BC]">
                  {activeMovie.type === 'tv' ? 'Series' : 'Cinema'}
                </span>
              </div>

              <h2 className="font-cinema uppercase text-white text-[clamp(2.35rem,6vw,5.25rem)] leading-[0.94] drop-shadow-[0_4px_28px_rgba(0,0,0,0.98)] max-w-2xl">
                {activeMovie.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-[#B8B4BC] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  <span>{activeMovie.imdbRating} IMDb</span>
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="text-white">{activeMovie.releaseYear}</span>
                {activeMovie.rating && (
                  <>
                    <span className="text-white/25" aria-hidden="true">·</span>
                    <span className="px-1.5 py-0.5 rounded border border-white/20 bg-[#141017] text-[11px] font-semibold tracking-wider text-white">
                      {activeMovie.rating}
                    </span>
                  </>
                )}
                {activeMovie.duration && (
                  <>
                    <span className="text-white/25" aria-hidden="true">·</span>
                    <span>{activeMovie.duration}</span>
                  </>
                )}
                {activeMovie.genres?.length > 0 && (
                  <>
                    <span className="text-white/25" aria-hidden="true">·</span>
                    <span className="text-[#F04478] font-semibold">
                      {activeMovie.genres.slice(0, 3).join(' · ')}
                    </span>
                  </>
                )}
              </div>

              <p className="text-sm sm:text-base text-[#B8B4BC] max-w-xl line-clamp-3 leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                {activeMovie.synopsis}
              </p>

              {/* Touch-Friendly Primary Actions */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-3.5 pt-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => (hasStream ? onPlay(activeMovie) : onDetails(activeMovie))}
                  className="cine-btn-primary px-6 sm:px-8 py-3.5 rounded-xl font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2.5 min-h-[48px] flex-1 sm:flex-none shadow-[0_4px_24px_rgba(229,9,53,0.55)] hover:shadow-[0_6px_32px_rgba(229,9,53,0.75)] hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
                  <span>Watch Now</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDetails(activeMovie)}
                  className="cine-btn-secondary px-5 sm:px-6 py-3.5 rounded-xl text-white font-semibold uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 min-h-[48px] flex-1 sm:flex-none bg-[#141017]/85 backdrop-blur-md border border-white/20 shadow-[0_4px_20px_rgba(0,0,0,0.7)] hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Info className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>More Info</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleWatchlist(activeMovie.id)}
                  aria-label={saved ? `Remove ${activeMovie.title} from watchlist` : `Add ${activeMovie.title} to watchlist`}
                  title={saved ? 'In Watchlist' : 'Add to Watchlist'}
                  className="min-w-[48px] min-h-[48px] p-3 rounded-xl bg-[#141017]/85 backdrop-blur-md hover:bg-[#19151B] text-white border border-white/20 hover:border-[#E50935]/60 shadow-[0_4px_20px_rgba(0,0,0,0.7)] transition-all flex items-center justify-center"
                >
                  {saved ? <Check className="w-5 h-5 text-emerald-400" /> : <Bookmark className="w-5 h-5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: 3-Poster 3D Cinematic Showcase */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div
              className="relative w-full h-[270px] sm:h-[370px] lg:h-[435px] flex items-center justify-center"
              style={{ perspective: '1400px' }}
            >
              {/* Subtle Stage Floor Spotlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 w-[74%] h-7 rounded-full blur-2xl bg-gradient-to-r from-transparent via-[#E50935]/40 to-transparent"
              />

              {/* LEFT ANGLED POSTER */}
              {leftMovie && (
                <button
                  key={`left-${leftMovie.id}`}
                  type="button"
                  onClick={() => onDetails(leftMovie)}
                  aria-label={`Open ${leftMovie.title} movie page`}
                  className="hero-poster-left group absolute z-10 w-[112px] sm:w-[162px] lg:w-[192px] aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 hover:border-[#E50935]/70 shadow-[0_24px_50px_-14px_rgba(0,0,0,0.92)] transition-all duration-500 ease-out focus-visible:outline-2 focus-visible:outline-[#E50935]"
                >
                  {renderPosterArtwork(leftMovie, 360)}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/25 group-hover:from-black/45 group-hover:via-transparent transition-colors duration-300" />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 text-left opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <span className="font-cinema text-sm sm:text-base uppercase tracking-wide text-white line-clamp-1">
                      {leftMovie.title}
                    </span>
                  </div>
                </button>
              )}

              {/* RIGHT ANGLED POSTER */}
              {rightMovie && (
                <button
                  key={`right-${rightMovie.id}`}
                  type="button"
                  onClick={() => onDetails(rightMovie)}
                  aria-label={`Open ${rightMovie.title} movie page`}
                  className="hero-poster-right group absolute z-10 w-[112px] sm:w-[162px] lg:w-[192px] aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 hover:border-[#E50935]/70 shadow-[0_24px_50px_-14px_rgba(0,0,0,0.92)] transition-all duration-500 ease-out focus-visible:outline-2 focus-visible:outline-[#E50935]"
                >
                  {renderPosterArtwork(rightMovie, 360)}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/25 group-hover:from-black/45 group-hover:via-transparent transition-colors duration-300" />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 text-left opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <span className="font-cinema text-sm sm:text-base uppercase tracking-wide text-white line-clamp-1">
                      {rightMovie.title}
                    </span>
                  </div>
                </button>
              )}

              {/* CENTER DOMINANT POSTER */}
              <button
                key={`center-${activeMovie.id}`}
                type="button"
                onClick={() => onDetails(activeMovie)}
                aria-label={`Open ${activeMovie.title} movie page`}
                className="hero-poster-center group relative z-20 w-[166px] sm:w-[228px] lg:w-[264px] aspect-[2/3] rounded-2xl overflow-hidden border border-[#E50935]/55 hover:border-[#E50935] shadow-[0_28px_68px_-14px_rgba(0,0,0,0.96),0_0_38px_-12px_rgba(229,9,53,0.45)] transition-all duration-500 ease-out hover:scale-[1.025] focus-visible:outline-2 focus-visible:outline-[#E50935]"
              >
                {renderPosterArtwork(activeMovie, 520, true)}
                <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10 rounded-2xl" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-between p-3.5">
                  <span className="font-cinema text-base uppercase tracking-wider text-white">
                    View Details
                  </span>
                  <span className="text-xs font-semibold text-amber-400">
                    ★ {activeMovie.imdbRating}
                  </span>
                </div>
              </button>
            </div>

            {/* Manual Carousel Controls */}
            {total > 1 && (
              <div className="mt-4 sm:mt-5 flex items-center justify-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous featured movie"
                  className="min-w-[44px] min-h-[44px] rounded-full bg-[#141017] hover:bg-[#E50935]/20 border border-white/15 hover:border-[#E50935]/70 text-white flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-2" role="tablist" aria-label="Featured movie slides">
                  {heroPool.map((item, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`Show ${item.title}`}
                        onClick={() => setActiveIndex(idx)}
                        className="py-3 px-0.5 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#E50935] rounded"
                      >
                        <span
                          className={`block h-1.5 rounded-full transition-all duration-300 ${
                            isActive
                              ? 'w-7 bg-[#E50935] shadow-[0_0_10px_rgba(229,9,53,0.75)]'
                              : 'w-2 bg-white/25 hover:bg-white/55'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <span className="text-xs font-semibold tracking-widest text-[#B8B4BC] tabular-nums select-none hidden sm:inline">
                  {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
                </span>

                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next featured movie"
                  className="min-w-[44px] min-h-[44px] rounded-full bg-[#141017] hover:bg-[#E50935]/20 border border-white/15 hover:border-[#E50935]/70 text-white flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
