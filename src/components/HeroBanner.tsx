import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Info,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Check,
  Film,
  Calendar,
  Clock,
  Star
} from 'lucide-react';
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
  return Boolean(
    item &&
      ((typeof item.backdropUrl === 'string' && item.backdropUrl.trim().length > 0) ||
        (typeof item.posterUrl === 'string' && item.posterUrl.trim().length > 0))
  );
}

function isPublishedItem(item: MovieItem): boolean {
  return (
    item.status !== 'draft' &&
    item.status !== 'archived' &&
    item.publishingStatus !== 'draft' &&
    item.publishingStatus !== 'archived'
  );
}

function splitDramaticTitle(rawTitle: string): { main: string; accent: string; suffix: string } {
  const trimmed = rawTitle.trim();
  const suffixMatch = trimmed.match(/^(.*?)(\s*\([^)]+\))$/);
  const core = (suffixMatch ? suffixMatch[1] : trimmed).trim();
  const suffix = suffixMatch ? suffixMatch[2] : '';

  const words = core.split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { main: core, accent: '', suffix };
  }
  return {
    main: words.slice(0, -1).join(' '),
    accent: words[words.length - 1],
    suffix
  };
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
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [portraitAspectByUrl, setPortraitAspectByUrl] = useState<Record<string, boolean>>({});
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
      const url = (item.backdropUrl || item.posterUrl || '').trim();
      const isCloudinary = url.includes('res.cloudinary.com');
      const isLocalPoster = url.startsWith('/src/') || url.startsWith('/');
      let tier = 0;
      if (item.heroFeatured) tier += 4000;
      if (item.backdropUrl) tier += 1200;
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
  if (!activeMovie || !activeMovie.title) {
    return (
      <section className="relative w-full overflow-hidden bg-[#050509] min-h-[420px] flex items-center justify-center px-4 text-center">
        <div className="flex flex-col items-center gap-3 max-w-md">
          <Film className="w-12 h-12 text-[#E50935]/60" />
          <h2 className="cine-section-heading text-2xl text-white">No featured content available yet.</h2>
          <p className="text-xs text-[#B8B4BC]">Add or publish movies and TV series through your Admin Panel to showcase them here.</p>
        </div>
      </section>
    );
  }
  const titleParts = useMemo(() => splitDramaticTitle(activeMovie.title || ''), [activeMovie.title]);

  const total = heroPool.length;
  const saved = isInWatchlist(activeMovie.id);
  const hasStream = Boolean(
    activeMovie.hasStreamingSource ||
      activeMovie.streamUrl ||
      (activeMovie.videoSources && activeMovie.videoSources.length > 0)
  );

  const heroImageUrl = useMemo(() => {
    if (!failedImages[`bd_${activeMovie.id}`] && activeMovie.backdropUrl) {
      return getOptimizedImageUrl(activeMovie.backdropUrl, 1600);
    }
    if (!failedImages[`ps_${activeMovie.id}`] && activeMovie.posterUrl) {
      return getOptimizedImageUrl(activeMovie.posterUrl, 1200);
    }
    return '';
  }, [activeMovie, failedImages]);

  const isPortraitArtwork =
    !activeMovie.backdropUrl ||
    Boolean(failedImages[`bd_${activeMovie.id}`]) ||
    Boolean(heroImageUrl && portraitAspectByUrl[heroImageUrl]);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (!heroImageUrl || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
    const isPortraitOrSquare = img.naturalHeight > img.naturalWidth * 0.92;
    setPortraitAspectByUrl(prev => {
      if (prev[heroImageUrl] === isPortraitOrSquare) return prev;
      return { ...prev, [heroImageUrl]: isPortraitOrSquare };
    });
  };

  const handleImageError = () => {
    if (activeMovie.backdropUrl && !failedImages[`bd_${activeMovie.id}`]) {
      setFailedImages(prev => ({ ...prev, [`bd_${activeMovie.id}`]: true }));
    } else if (activeMovie.posterUrl && !failedImages[`ps_${activeMovie.id}`]) {
      setFailedImages(prev => ({ ...prev, [`ps_${activeMovie.id}`]: true }));
    }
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

  const leadTalent =
    activeMovie.cast?.[0]?.name ||
    activeMovie.director ||
    (activeMovie.type === 'tv' ? 'Featured Series' : 'Featured Premiere');

  const topGenres = (activeMovie.genres || []).slice(0, 3);
  const runtimeDisplay = (activeMovie.runtime || activeMovie.duration || '').trim();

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
      className="relative w-full overflow-hidden bg-[#050509] min-h-[475px] sm:min-h-[520px] lg:min-h-[580px] xl:min-h-[620px] 2xl:min-h-[660px] flex items-end sm:items-center focus:outline-none"
    >
      {/* Locked Cinematic Black + Red + Electric Blue + Purple Stage */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* Ambient Electric Blue & Crimson/Purple Atmospheric Halos Behind Stage (never covering artwork face) */}
        <div
          className="absolute -top-24 left-[18%] w-[460px] h-[460px] rounded-full blur-[130px] opacity-35"
          style={{ backgroundColor: 'rgba(229, 9, 53, 0.45)' }}
        />
        <div
          className="absolute top-6 right-[28%] w-[440px] h-[440px] rounded-full blur-[135px] opacity-35"
          style={{ backgroundColor: 'rgba(59, 130, 246, 0.4)' }}
        />
        <div
          className="absolute -bottom-16 right-[4%] w-[420px] h-[420px] rounded-full blur-[130px] opacity-30"
          style={{ backgroundColor: 'rgba(139, 92, 246, 0.42)' }}
        />

        {heroImageUrl ? (
          <img
            key={heroImageUrl}
            src={heroImageUrl}
            alt={getDescriptivePosterAlt(activeMovie)}
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={handleImageLoad}
            onError={handleImageError}
            className={`absolute inset-y-0 right-0 h-full transition-opacity duration-500 ${
              isPortraitArtwork
                ? 'w-full sm:w-[62%] lg:w-[50%] xl:w-[46%] object-cover object-[center_14%] sm:object-[center_16%] lg:[mask-image:linear-gradient(to_left,black_64%,rgba(0,0,0,0.48)_84%,transparent_100%)]'
                : 'w-full lg:w-[82%] xl:w-[78%] object-cover object-[center_14%] sm:object-[62%_18%] lg:[mask-image:linear-gradient(to_left,black_68%,rgba(0,0,0,0.52)_85%,transparent_100%)]'
            }`}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1A0810] via-[#0C0B16] to-[#050509] flex items-center justify-end pr-20 opacity-40">
            <Film className="w-40 h-40 text-[#E50935]/30" />
          </div>
        )}

        {/* Smooth Multi-Stop Dark Left Scrim for Crisp Text Contrast Without Altering Artwork Colors */}
        <div className="hidden sm:block absolute inset-0 bg-gradient-to-r from-[#050509] via-[#050509]/72 lg:via-[#050509]/42 to-transparent" />
        <div className="hidden lg:block absolute inset-y-0 left-0 w-[52%] bg-gradient-to-r from-[#050509] via-[#050509]/80 to-transparent" />
        <div className="sm:hidden absolute inset-0 bg-gradient-to-t from-[#050509] via-[#050509]/70 to-[#050509]/25" />

        {/* Top & Bottom Seamless Vignettes */}
        <div className="absolute inset-x-0 bottom-0 h-36 sm:h-32 bg-gradient-to-t from-[#050509] via-[#050509]/85 sm:via-[#050509]/80 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#050509]/75 to-transparent" />
      </div>

      {/* Left-Side Movie Information */}
      <div className="relative z-10 max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full px-5 sm:px-12 md:px-12 pt-24 sm:pt-24 pb-16 sm:pb-20">
        <div key={activeMovie.id} className="hero-text-fade max-w-xl flex flex-col items-start gap-2 sm:gap-2.5">
          {leadTalent && (
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.34em] text-white/90 drop-shadow">
              {leadTalent}
            </span>
          )}

          {/* Condensed Cinematic Title (White Primary + Crimson Final Accent) */}
          <h1
            className="cv-hero-title uppercase text-white text-[clamp(2.25rem,9vw,3rem)] sm:text-[clamp(2.85rem,6.3vw,5.15rem)] leading-[0.9] sm:leading-[0.88] max-w-xl"
            style={{ textShadow: '0 10px 30px rgba(0, 0, 0, 0.94), 0 2px 10px rgba(0, 0, 0, 0.85)' }}
          >
            <span>{titleParts.main}</span>
            {titleParts.accent && (
              <>
                {' '}
                <span className="text-[#E50935]">
                  {titleParts.accent}
                </span>
              </>
            )}
            {titleParts.suffix && (
              <span className="text-[0.54em] tracking-[0.08em] text-white/85 align-middle ml-2">
                {titleParts.suffix}
              </span>
            )}
          </h1>

          {/* Tagline */}
          {activeMovie.tagline?.trim() && (
            <p className="text-[11px] sm:text-sm font-semibold italic uppercase tracking-[0.22em] sm:tracking-[0.26em] text-white/90 drop-shadow">
              {activeMovie.tagline.trim()}
            </p>
          )}

          {/* Metadata Strip + Rating + Rounded Genre Chips */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11.5px] sm:text-xs font-semibold text-white/88 pt-0.5">
            {typeof activeMovie.imdbRating === 'number' && activeMovie.imdbRating > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-400 font-bold tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>{activeMovie.imdbRating.toFixed(1)}</span>
              </span>
            )}
            {activeMovie.releaseYear > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-white/75" />
                <span>{activeMovie.releaseYear}</span>
              </span>
            )}
            {activeMovie.rating && (
              <span className="px-1.5 py-0.5 rounded border border-white/30 bg-white/[0.06] text-[10px] font-bold uppercase leading-none">
                {activeMovie.rating}
              </span>
            )}
            {runtimeDisplay && (
              <span className="hidden xs:inline-flex items-center gap-1 text-white/85">
                <Clock className="w-3.5 h-3.5 text-white/75" />
                <span>{runtimeDisplay}</span>
              </span>
            )}
            {topGenres.map((genre, idx) => (
              <span
                key={genre}
                className={`${idx >= 2 ? 'hidden sm:inline-flex' : 'inline-flex'} px-2 sm:px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-[#3B82F6]/30 text-[10.5px] sm:text-[11px] font-medium text-white/90 backdrop-blur-md`}
              >
                {genre}
              </span>
            ))}
          </div>

          {activeMovie.synopsis && (
            <p className="text-xs sm:text-[14px] text-white/82 max-w-lg line-clamp-2 sm:line-clamp-3 leading-relaxed drop-shadow mt-0.5">
              {activeMovie.synopsis}
            </p>
          )}

          {/* Primary Actions Matching Approved Screenshot */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 pt-1.5 sm:pt-2">
            <button
              type="button"
              onClick={() => (hasStream ? onPlay(activeMovie) : onDetails(activeMovie))}
              className="px-5 sm:px-6 py-2.5 rounded-full font-bold text-xs sm:text-sm text-white flex items-center justify-center gap-2 min-h-[42px] bg-gradient-to-r from-[#FF1744] via-[#E50935] to-[#C8102E] border border-[#FF7A98]/45 shadow-[0_0_24px_rgba(229,9,53,0.58),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all duration-200 hover:brightness-110 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Watch Now</span>
            </button>

            <button
              type="button"
              onClick={() => onDetails(activeMovie)}
              className="cv-liquid-control px-4 sm:px-5 py-2.5 rounded-full text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 min-h-[42px] hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Info className="w-4 h-4" />
              <span>More Info</span>
            </button>

            <button
              type="button"
              onClick={() => toggleWatchlist(activeMovie.id)}
              aria-label={saved ? `Remove ${activeMovie.title} from watchlist` : `Add ${activeMovie.title} to watchlist`}
              title={saved ? 'In Watchlist' : 'Add to Watchlist'}
              className="cv-liquid-control w-[42px] h-[42px] rounded-xl text-white flex items-center justify-center shrink-0"
            >
              {saved ? <Check className="w-4 h-4 text-emerald-400" /> : <Bookmark className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Previous & Next Slider Arrows */}
      {total > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous featured movie"
            className="cv-liquid-control absolute left-2.5 sm:left-2.5 xl:left-[max(0.75rem,calc((100vw-1440px)/2+0.5rem))] 2xl:left-[max(1rem,calc((100vw-1600px)/2+0.5rem))] top-[34%] sm:top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full text-white flex items-center justify-center hover:scale-105 active:scale-95"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Next featured movie"
            className="cv-liquid-control absolute right-2.5 sm:right-2.5 xl:right-[max(0.75rem,calc((100vw-1440px)/2+0.5rem))] 2xl:right-[max(1rem,calc((100vw-1600px)/2+0.5rem))] top-[34%] sm:top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full text-white flex items-center justify-center hover:scale-105 active:scale-95"
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* Bottom-Right Slider Pagination Indicators */}
          <div
            className="absolute bottom-9 sm:bottom-10 right-4 sm:right-6 md:right-12 xl:right-[max(3rem,calc((100vw-1440px)/2+3rem))] 2xl:right-[max(3rem,calc((100vw-1600px)/2+3rem))] z-20 flex items-center gap-1.5"
            role="tablist"
            aria-label="Featured movie slides"
          >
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
                  className="p-1 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#E50935] rounded"
                >
                  <span
                    className={`block h-2 rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-7 bg-[#E50935] shadow-[0_0_12px_rgba(229,9,53,0.9)]'
                        : 'w-2 bg-white/40 hover:bg-white/75'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
};

