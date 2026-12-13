import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Info,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Check,
  Star
} from 'lucide-react';
import { MovieItem } from '../types/movie';
import {
  HeroBannerMigrationState,
  HeroBannerRecord,
  resolveLanguageLabel,
  sanitizeHeroRuntimeText
} from '../types/heroBanner';
import { useAuth } from '../context/AuthContext';
import { getDescriptivePosterAlt, getOptimizedImageUrl } from '../utils/seoImage';
import {
  ArtworkMood,
  analyzeImageArtworkMood,
  detectHeroTheme
} from '../utils/heroTheme';

interface HeroBannerProps {
  movie?: MovieItem | null;
  movies?: MovieItem[];
  customHeroBanners?: HeroBannerRecord[];
  migrationState?: HeroBannerMigrationState | null;
  onPlay: (movie: MovieItem) => void;
  onDetails: (movie: MovieItem) => void;
  onSearchTitle?: (title: string) => void;
  onNavigatePath?: (path: string) => void;
}

interface HeroSlide {
  id: string;
  title: string;
  genres: string[];
  genreText?: string;
  heroBannerUrl: string;
  backdropUrl: string;
  posterUrl: string;
  releaseYear: number;
  rating: string;
  imdbRating: number;
  runtimeDisplay: string;
  language: string;
  synopsis: string;
  tagline: string;
  watchUrl: string;
  moreInfoUrl: string;
  type: 'movie' | 'tv';
  isCustomBanner: boolean;
  sourceMovie: MovieItem | null;
  themeInput: MovieItem;
}

const AUTO_SLIDE_MS = 5500;
const MAX_HERO_SLIDES = 8;
const LOCKED_HERO_FONT_FAMILY = "'Montserrat', 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif";
const LOCKED_HERO_FONT_WEIGHT = 800;
const LOCKED_HERO_LETTER_SPACING = '-0.015em';

function getTimestampValue(value?: string): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function hasValidArtwork(item?: MovieItem | null): item is MovieItem {
  return Boolean(
    item &&
      ((typeof item.heroBannerUrl === 'string' && item.heroBannerUrl.trim().length > 0) ||
        (typeof item.backdropUrl === 'string' && item.backdropUrl.trim().length > 0) ||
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

function formatMovieTitle(rawTitle: string): { main: string; subtitle?: string } {
  const trimmed = rawTitle.trim();
  const colonIndex = trimmed.indexOf(':');
  if (colonIndex > 2 && colonIndex < trimmed.length - 2) {
    return {
      main: trimmed.slice(0, colonIndex).trim(),
      subtitle: trimmed.slice(colonIndex + 1).trim()
    };
  }
  return { main: trimmed };
}

function isExternalHttpUrl(url?: string): boolean {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  movie,
  movies = [],
  customHeroBanners = [],
  migrationState = null,
  onPlay,
  onDetails,
  onSearchTitle,
  onNavigatePath
}) => {
  const { isInWatchlist, toggleWatchlist } = useAuth();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [portraitAspectByUrl, setPortraitAspectByUrl] = useState<Record<string, boolean>>({});
  const [artworkMoods, setArtworkMoods] = useState<Record<string, ArtworkMood>>({});
  const touchStartX = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const heroPool = useMemo<HeroSlide[]>(() => {
    const slides: HeroSlide[] = [];
    const linkedMovieIdsCovered = new Set<string>();

    // 1. Managed Hero Banners (featuredContent) synced live from Firestore
    for (const banner of customHeroBanners) {
      if (!banner || banner.status !== 'published') continue;
      if (!banner.heroBannerUrl?.trim() || !banner.title?.trim()) continue;

      const linked =
        (banner.linkedMovieId
          ? movies.find((m) => m.id === banner.linkedMovieId && isPublishedItem(m))
          : undefined) ||
        (banner.sourceMovieId
          ? movies.find((m) => m.id === banner.sourceMovieId && isPublishedItem(m))
          : undefined) ||
        movies.find(
          (m) =>
            isPublishedItem(m) &&
            m.title.trim().toLowerCase() === banner.title.trim().toLowerCase()
        ) ||
        null;

      if (linked) {
        linkedMovieIdsCovered.add(linked.id);
      }
      if (banner.linkedMovieId) linkedMovieIdsCovered.add(banner.linkedMovieId);
      if (banner.sourceMovieId) linkedMovieIdsCovered.add(banner.sourceMovieId);

      const resolvedGenres = banner.genres || [];
      const resolvedReleaseYear = banner.releaseYear ?? (linked?.releaseYear || 0);
      const resolvedAgeRating = (banner.ageRating ?? linked?.rating ?? '').trim();
      const resolvedImdbRating =
        banner.imdbRating ??
        (typeof linked?.imdbRating === 'number' ? linked.imdbRating : 0);
      const resolvedRuntime = sanitizeHeroRuntimeText(
        banner.runtimeDisplay,
        linked?.runtime || linked?.duration
      );
      const resolvedLanguage =
        (banner.language || '').trim() ||
        resolveLanguageLabel(linked?.language, linked?.originalLanguage);
      const resolvedSynopsis =
        banner.description !== undefined
          ? banner.description.trim()
          : (linked?.synopsis || '').trim();
      const resolvedTagline =
        banner.description !== undefined ? '' : (linked?.tagline || '').trim();
      const resolvedType = banner.contentType || linked?.type || 'movie';
      const resolvedBackdrop = (banner.backdropUrl || linked?.backdropUrl || '').trim();
      const resolvedPoster = (banner.posterUrl || linked?.posterUrl || '').trim();

      const syntheticItem: MovieItem = {
        id: banner.id,
        title: banner.title.trim(),
        type: resolvedType,
        genres: resolvedGenres,
        releaseYear: resolvedReleaseYear,
        rating: resolvedAgeRating,
        imdbRating: resolvedImdbRating,
        matchScore: 0,
        duration: resolvedRuntime,
        synopsis: resolvedSynopsis,
        posterUrl: resolvedPoster,
        backdropUrl: resolvedBackdrop,
        heroBannerUrl: banner.heroBannerUrl.trim(),
        cast: [],
        director: '',
        reviews: []
      };

      slides.push({
        id: `custom_${banner.id}`,
        title: banner.title.trim(),
        genres: resolvedGenres,
        genreText: banner.genreText,
        heroBannerUrl: banner.heroBannerUrl.trim(),
        backdropUrl: resolvedBackdrop,
        posterUrl: resolvedPoster,
        releaseYear: resolvedReleaseYear,
        rating: resolvedAgeRating,
        imdbRating: resolvedImdbRating,
        runtimeDisplay: resolvedRuntime,
        language: resolvedLanguage,
        synopsis: resolvedSynopsis,
        tagline: resolvedTagline,
        watchUrl: (banner.watchUrl || '').trim(),
        moreInfoUrl: (banner.moreInfoUrl || '').trim(),
        type: resolvedType,
        isCustomBanner: true,
        sourceMovie: linked,
        themeInput: syntheticItem
      });
    }

    // Once Admin Panel has auto-imported/taken over Hero Banner management,
    // reflect Active/Inactive/Removed/Ordered banners strictly from featuredContent.
    if (migrationState?.managed) {
      return slides.slice(0, MAX_HERO_SLIDES);
    }

    // 2. Pre-migration catalog fallback (preserves public website banners prior to first Admin import)
    const dismissedSet = new Set(migrationState?.dismissedMovieIds || []);
    const sourceList = movies.length > 0 ? movies : movie ? [movie] : [];
    const seenIds = new Set<string>();
    const eligibleCatalog: MovieItem[] = [];

    for (const item of sourceList) {
      if (
        !item ||
        seenIds.has(item.id) ||
        linkedMovieIdsCovered.has(item.id) ||
        dismissedSet.has(item.id)
      ) {
        continue;
      }
      if (!isPublishedItem(item) || !hasValidArtwork(item)) continue;
      seenIds.add(item.id);
      eligibleCatalog.push(item);
    }

    if (
      slides.length === 0 &&
      eligibleCatalog.length === 0 &&
      movie &&
      hasValidArtwork(movie) &&
      !dismissedSet.has(movie.id)
    ) {
      eligibleCatalog.push(movie);
    }

    const getTier = (item: MovieItem): number => {
      const url = (item.heroBannerUrl || item.backdropUrl || item.posterUrl || '').trim();
      const isCloudinary = url.includes('res.cloudinary.com');
      const isLocalPoster = url.startsWith('/src/') || url.startsWith('/');
      let tier = 0;
      if (item.heroBannerUrl) tier += 5000;
      if (item.heroFeatured) tier += 4000;
      if (item.backdropUrl) tier += 1200;
      if (isCloudinary) tier += 3000;
      else if (isLocalPoster) tier += 2000;
      if (item.type === 'movie') tier += 500;
      if (item.featured) tier += 250;
      if (item.trending) tier += 100;
      return tier;
    };

    const sortedCatalog = [...eligibleCatalog].sort((a, b) => {
      const tierDiff = getTier(b) - getTier(a);
      if (tierDiff !== 0) return tierDiff;
      const freshDiff =
        Math.max(getTimestampValue(b.updatedAt), getTimestampValue(b.createdAt)) -
        Math.max(getTimestampValue(a.updatedAt), getTimestampValue(a.createdAt));
      if (freshDiff !== 0) return freshDiff;
      return (b.popularity || 0) - (a.popularity || 0);
    });

    for (const item of sortedCatalog) {
      slides.push({
        id: item.id,
        title: item.title || '',
        genres: Array.isArray(item.genres) ? item.genres : [],
        heroBannerUrl: (item.heroBannerUrl || '').trim(),
        backdropUrl: (item.backdropUrl || '').trim(),
        posterUrl: (item.posterUrl || '').trim(),
        releaseYear: item.releaseYear || 0,
        rating: (item.rating || '').trim(),
        imdbRating: typeof item.imdbRating === 'number' ? item.imdbRating : 0,
        runtimeDisplay: sanitizeHeroRuntimeText(item.runtime, item.duration),
        language: resolveLanguageLabel(item.language, item.originalLanguage),
        synopsis: (item.synopsis || '').trim(),
        tagline: (item.tagline || '').trim(),
        watchUrl: '',
        moreInfoUrl: '',
        type: item.type || 'movie',
        isCustomBanner: false,
        sourceMovie: item,
        themeInput: item
      });
    }

    return slides.slice(0, MAX_HERO_SLIDES);
  }, [customHeroBanners, migrationState, movies, movie]);

  useEffect(() => {
    if (heroPool.length > 0 && activeIndex >= heroPool.length) {
      setActiveIndex(0);
    }
  }, [heroPool.length, activeIndex]);

  const resetTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (heroPool.length <= 1 || isPaused || prefersReducedMotion) return;
    timerRef.current = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % heroPool.length);
    }, AUTO_SLIDE_MS);
  }, [heroPool.length, isPaused, prefersReducedMotion]);

  useEffect(() => {
    resetTimer();
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [resetTimer]);

  const handleNext = useCallback(() => {
    if (heroPool.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % heroPool.length);
    resetTimer();
  }, [heroPool.length, resetTimer]);

  const handlePrev = useCallback(() => {
    if (heroPool.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + heroPool.length) % heroPool.length);
    resetTimer();
  }, [heroPool.length, resetTimer]);

  useEffect(() => {
    if (heroPool.length <= 1) return;
    heroPool.forEach((slide) => {
      const url = slide.heroBannerUrl || slide.backdropUrl || slide.posterUrl;
      if (url) {
        const pre = new Image();
        pre.src = getOptimizedImageUrl(url, 1600);
      }
    });
  }, [heroPool]);

  const activeSlide = heroPool[activeIndex] || null;

  const formattedTitle = useMemo(() => {
    return formatMovieTitle(activeSlide?.title || '');
  }, [activeSlide?.title]);

  const activeImageSource = useMemo(() => {
    if (!activeSlide) return { url: '', kind: 'none' as const };
    if (!failedImages[`hb_${activeSlide.id}`] && activeSlide.heroBannerUrl) {
      return {
        url: getOptimizedImageUrl(activeSlide.heroBannerUrl, 1800),
        kind: 'heroBanner' as const
      };
    }
    if (!failedImages[`bd_${activeSlide.id}`] && activeSlide.backdropUrl) {
      return {
        url: getOptimizedImageUrl(activeSlide.backdropUrl, 1600),
        kind: 'backdrop' as const
      };
    }
    if (!failedImages[`ps_${activeSlide.id}`] && activeSlide.posterUrl) {
      return {
        url: getOptimizedImageUrl(activeSlide.posterUrl, 1200),
        kind: 'poster' as const
      };
    }
    return { url: '', kind: 'none' as const };
  }, [activeSlide, failedImages]);

  const heroImageUrl = activeImageSource.url;
  const isCustomHeroBanner = activeImageSource.kind === 'heroBanner';
  const activeSlideId = activeSlide?.id || '';

  useEffect(() => {
    if (!activeSlideId || !heroImageUrl || artworkMoods[activeSlideId]) return;
    let cancelled = false;
    void analyzeImageArtworkMood(heroImageUrl).then((mood) => {
      if (!cancelled && mood) {
        setArtworkMoods((prev) =>
          prev[activeSlideId] ? prev : { ...prev, [activeSlideId]: mood }
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeSlideId, heroImageUrl, artworkMoods]);

  const heroTheme = useMemo(() => {
    return detectHeroTheme(
      activeSlide?.themeInput || null,
      activeSlide?.id ? artworkMoods[activeSlide.id] : null
    );
  }, [activeSlide, artworkMoods]);

  if (!activeSlide || !activeSlide.title) {
    return (
      <section className="relative w-full overflow-hidden bg-[#050509] min-h-[340px] flex items-center justify-center px-4 text-center">
        <div className="flex flex-col items-center gap-3 max-w-md">
          <div className="w-12 h-12 rounded-full bg-[#E50935]/15 border border-[#E50935]/30 flex items-center justify-center">
            <Play className="w-5 h-5 text-[#E50935]" />
          </div>
          <h2 className="cine-section-heading text-xl sm:text-2xl text-white">No featured content available yet.</h2>
          <p className="text-xs text-[#B8B4BC]">Add or activate Hero Banners through your Admin Panel to showcase them here.</p>
        </div>
      </section>
    );
  }

  const total = heroPool.length;
  const linkedMovie = activeSlide.sourceMovie;
  const saved = linkedMovie ? isInWatchlist(linkedMovie.id) : false;
  const hasStream = Boolean(
    linkedMovie &&
      (linkedMovie.hasStreamingSource ||
        linkedMovie.streamUrl ||
        (linkedMovie.videoSources && linkedMovie.videoSources.length > 0))
  );

  const isPortraitArtwork =
    !isCustomHeroBanner &&
    (activeImageSource.kind === 'poster' ||
      !activeSlide.backdropUrl ||
      Boolean(failedImages[`bd_${activeSlide.id}`]) ||
      Boolean(heroImageUrl && portraitAspectByUrl[heroImageUrl]));

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (!heroImageUrl || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
    const isPortraitOrSquare = img.naturalHeight > img.naturalWidth * 0.95;
    setPortraitAspectByUrl((prev) => {
      if (prev[heroImageUrl] === isPortraitOrSquare) return prev;
      return { ...prev, [heroImageUrl]: isPortraitOrSquare };
    });
  };

  const handleImageError = () => {
    if (activeImageSource.kind === 'heroBanner' && !failedImages[`hb_${activeSlide.id}`]) {
      setFailedImages((prev) => ({ ...prev, [`hb_${activeSlide.id}`]: true }));
    } else if (activeSlide.backdropUrl && !failedImages[`bd_${activeSlide.id}`]) {
      setFailedImages((prev) => ({ ...prev, [`bd_${activeSlide.id}`]: true }));
    } else if (activeSlide.posterUrl && !failedImages[`ps_${activeSlide.id}`]) {
      setFailedImages((prev) => ({ ...prev, [`ps_${activeSlide.id}`]: true }));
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

  const handleSelectIndex = (idx: number) => {
    setActiveIndex(idx);
    resetTimer();
  };

  const handlePrimaryWatch = () => {
    const customWatch = activeSlide.watchUrl;
    if (customWatch && customWatch.startsWith('/')) {
      onNavigatePath?.(customWatch);
      return;
    }
    if (linkedMovie) {
      if (hasStream) onPlay(linkedMovie);
      else onDetails(linkedMovie);
    } else {
      onSearchTitle?.(activeSlide.title);
    }
  };

  const handleMoreInfo = () => {
    const customInfo = activeSlide.moreInfoUrl;
    if (customInfo && customInfo.startsWith('/')) {
      onNavigatePath?.(customInfo);
      return;
    }
    if (linkedMovie) {
      onDetails(linkedMovie);
    } else {
      onSearchTitle?.(activeSlide.title);
    }
  };

  const displayGenres = activeSlide.isCustomBanner
    ? activeSlide.genres
    : activeSlide.genres.slice(0, 3);

  const showImdb = activeSlide.imdbRating > 0;
  const showYear = activeSlide.releaseYear > 0;
  const showRating = Boolean(activeSlide.rating);
  const showRuntime = Boolean(activeSlide.runtimeDisplay);
  const showLanguage = Boolean(activeSlide.language);

  const hasPrecedingMetadata =
    showImdb || showYear || showRating || showRuntime || showLanguage;

  const kickerLabel = activeSlide.isCustomBanner
    ? activeSlide.type === 'tv'
      ? 'Featured Series'
      : 'Featured'
    : activeSlide.type === 'tv'
      ? heroTheme.kickerText.replace('Movie', 'Series').replace('Premiere', 'Series')
      : heroTheme.kickerText;

  const watchIsExternal = isExternalHttpUrl(activeSlide.watchUrl);
  const infoIsExternal = isExternalHttpUrl(activeSlide.moreInfoUrl);

  const watchBtnClass = `px-4 sm:px-5 py-2 sm:py-2.5 rounded-full font-bold text-xs sm:text-[13px] text-white flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] ${heroTheme.primaryButtonGradient} border ${heroTheme.primaryButtonBorder} transition-all duration-300 hover:brightness-110 hover:scale-[1.03] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer`;
  const infoBtnClass =
    'px-4 py-2 sm:py-2.5 rounded-full text-white font-semibold text-xs sm:text-[13px] flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] bg-[#12101F]/80 hover:bg-[#1C1832] border border-white/15 hover:border-white/40 backdrop-blur-md transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <section
      aria-label="Featured movie showcase"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full overflow-hidden bg-[#06050B] min-h-[340px] sm:min-h-[380px] md:aspect-[2.7/1] md:min-h-[380px] lg:aspect-[3/1] lg:min-h-[410px] lg:max-h-[500px] flex flex-col justify-end focus:outline-none"
    >
      {/* Full-Width 3:1 Cinematic Background Artwork & Dynamic Mood Atmospherics */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute top-6 left-[8%] w-[420px] h-[420px] rounded-full blur-[130px] opacity-30 transition-all duration-700 pointer-events-none"
          style={{ backgroundColor: heroTheme.nebulaLeft }}
        />
        <div
          className="absolute top-4 right-[10%] w-[420px] h-[420px] rounded-full blur-[140px] opacity-30 transition-all duration-700 pointer-events-none"
          style={{ backgroundColor: heroTheme.nebulaRight }}
        />

        {heroImageUrl ? (
          isPortraitArtwork ? (
            <>
              <img
                key={`${heroImageUrl}_bg`}
                src={heroImageUrl}
                alt=""
                aria-hidden="true"
                decoding="async"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center blur-2xl scale-110 opacity-65 transition-opacity duration-700"
              />
              <div
                className="absolute inset-y-0 right-0 sm:right-6 md:right-12 lg:right-20 w-[64%] sm:w-[44%] md:w-[38%] lg:w-[34%] h-full overflow-hidden"
                style={{
                  maskImage: 'linear-gradient(to right, transparent 0%, black 22%, black 88%, transparent 100%)',
                  WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 22%, black 88%, transparent 100%)'
                }}
              >
                <img
                  key={heroImageUrl}
                  src={heroImageUrl}
                  alt={getDescriptivePosterAlt(activeSlide.themeInput)}
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onLoad={handleImageLoad}
                  onError={handleImageError}
                  className="w-full h-full object-cover object-top transition-opacity duration-700 ease-out"
                />
              </div>
            </>
          ) : (
            <img
              key={heroImageUrl}
              src={heroImageUrl}
              alt={getDescriptivePosterAlt(activeSlide.themeInput)}
              fetchPriority="high"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={handleImageLoad}
              onError={handleImageError}
              className="absolute inset-0 w-full h-full object-cover object-[center_24%] transition-opacity duration-700 ease-out"
            />
          )
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1A0B2E] via-[#0B0914] to-[#050509] flex items-center justify-end pr-20 opacity-40">
            <Play className="w-32 h-32 text-[#8B5CF6]/20" />
          </div>
        )}

        {/* Targeted Scrims: Keep Full Artwork Bright & Sharp, Darken Only Behind Lower-Left Text */}
        <div
          className={`sm:hidden absolute inset-0 ${
            heroTheme.scrimStrong
              ? 'bg-[radial-gradient(ellipse_110%_75%_at_35%_95%,rgba(5,5,9,0.82)_0%,rgba(5,5,9,0.48)_48%,transparent_80%)]'
              : 'bg-[radial-gradient(ellipse_110%_72%_at_35%_95%,rgba(5,5,9,0.72)_0%,rgba(5,5,9,0.36)_46%,transparent_76%)]'
          }`}
        />
        <div
          className={`hidden sm:block absolute inset-0 ${
            heroTheme.scrimStrong
              ? 'bg-[radial-gradient(ellipse_62%_78%_at_14%_92%,rgba(5,5,9,0.82)_0%,rgba(5,5,9,0.48)_46%,transparent_78%)]'
              : 'bg-[radial-gradient(ellipse_58%_74%_at_14%_92%,rgba(5,5,9,0.72)_0%,rgba(5,5,9,0.36)_44%,transparent_75%)]'
          }`}
        />
        <div className="absolute inset-x-0 bottom-0 h-16 sm:h-20 bg-gradient-to-t from-[#050509]/85 via-[#050509]/30 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-10 sm:h-12 bg-gradient-to-b from-[#050509]/28 to-transparent" />
      </div>

      {/* Lower-Left Movie Information & Action Buttons */}
      <div className="relative z-10 max-w-[1440px] 2xl:max-w-[1600px] mx-auto w-full px-5 sm:px-10 md:px-12 pt-20 sm:pt-24 pb-11 sm:pb-12 lg:pb-14">
        <div key={activeSlide.id} className="hero-text-fade max-w-lg lg:max-w-xl flex flex-col items-start gap-1.5 sm:gap-2">
          {/* Dynamic Theme Kicker Badge */}
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full ${heroTheme.badgeBg} border ${heroTheme.badgeBorder} backdrop-blur-md transition-all duration-500`}
            style={{ boxShadow: heroTheme.badgeShadow }}
          >
            <Star className={`w-3 h-3 ${heroTheme.badgeIconColor}`} />
            <span className="text-[10px] sm:text-[11px] font-bold text-white tracking-wider uppercase">
              {kickerLabel}
            </span>
          </div>

          {/* Movie Title */}
          <h1
            className="text-xl sm:text-3xl lg:text-[38px] leading-[1.08] text-white [text-wrap:balance] drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)] max-w-xl select-none transition-all duration-300"
            style={{
              fontFamily: LOCKED_HERO_FONT_FAMILY,
              fontWeight: LOCKED_HERO_FONT_WEIGHT,
              letterSpacing: LOCKED_HERO_LETTER_SPACING
            }}
          >
            <span className="text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
              {formattedTitle.main}
            </span>
            {formattedTitle.subtitle && (
              <span
                className="block text-base sm:text-xl lg:text-2xl font-bold mt-0.5 tracking-normal transition-colors duration-500"
                style={{
                  color: heroTheme.line2Color,
                  textShadow: heroTheme.line2Glow
                }}
              >
                {formattedTitle.subtitle}
              </span>
            )}
          </h1>

          {/* Clean Metadata & Genre Row */}
          {(hasPrecedingMetadata || displayGenres.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-medium text-white/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              {showImdb && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-400 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>{activeSlide.imdbRating.toFixed(1)}</span>
                </span>
              )}
              {showYear && (
                <>
                  {showImdb && (
                    <span className="text-white/30 select-none" aria-hidden="true">·</span>
                  )}
                  <span className="text-white/85 tabular-nums">{activeSlide.releaseYear}</span>
                </>
              )}
              {showRating && (
                <>
                  {(showImdb || showYear) && (
                    <span className="text-white/30 select-none" aria-hidden="true">·</span>
                  )}
                  <span className="px-1.5 py-0.5 rounded border border-white/20 bg-white/10 text-[10px] font-bold uppercase tracking-wider text-white/90">
                    {activeSlide.rating}
                  </span>
                </>
              )}
              {showRuntime && (
                <>
                  {(showImdb || showYear || showRating) && (
                    <span className="text-white/30 select-none" aria-hidden="true">·</span>
                  )}
                  <span className="text-white/75">{activeSlide.runtimeDisplay}</span>
                </>
              )}
              {showLanguage && (
                <>
                  {(showImdb || showYear || showRating || showRuntime) && (
                    <span className="text-white/30 select-none" aria-hidden="true">·</span>
                  )}
                  <span className="text-white/85">{activeSlide.language}</span>
                </>
              )}
              {displayGenres.length > 0 && (
                <>
                  {hasPrecedingMetadata && (
                    <span className="text-white/30 select-none" aria-hidden="true">·</span>
                  )}
                  <span
                    className="font-semibold transition-colors duration-300"
                    style={{ color: heroTheme.line2Color }}
                  >
                    {displayGenres.join(' · ')}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Concise Synopsis / Description */}
          {activeSlide.synopsis ? (
            <p className="text-xs sm:text-[13px] text-white/80 line-clamp-1 sm:line-clamp-2 leading-relaxed max-w-md drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {activeSlide.synopsis}
            </p>
          ) : activeSlide.tagline ? (
            <p className="text-xs sm:text-[13px] italic text-white/85 line-clamp-1 sm:line-clamp-2 max-w-md leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              &ldquo;{activeSlide.tagline}&rdquo;
            </p>
          ) : null}

          {/* Lower-Left Action Buttons */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 pt-1">
            {watchIsExternal ? (
              <a
                href={activeSlide.watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={watchBtnClass}
                style={{ boxShadow: heroTheme.primaryButtonShadow }}
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Watch Now</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handlePrimaryWatch}
                className={watchBtnClass}
                style={{ boxShadow: heroTheme.primaryButtonShadow }}
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Watch Now</span>
              </button>
            )}

            {infoIsExternal ? (
              <a
                href={activeSlide.moreInfoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={infoBtnClass}
              >
                <Info className="w-3.5 h-3.5 text-white/90" />
                <span>More Info</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handleMoreInfo}
                className={infoBtnClass}
              >
                <Info className="w-3.5 h-3.5 text-white/90" />
                <span>More Info</span>
              </button>
            )}

            {linkedMovie && (
              <button
                type="button"
                onClick={() => toggleWatchlist(linkedMovie.id)}
                aria-label={saved ? `Remove ${activeSlide.title} from watchlist` : `Add ${activeSlide.title} to watchlist`}
                title={saved ? 'In Watchlist' : 'Add to Watchlist'}
                className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full text-white font-semibold text-xs sm:text-[13px] flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[42px] bg-[#12101F]/80 hover:bg-[#1C1832] border border-white/15 hover:border-white/40 backdrop-blur-md transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {saved ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="hidden md:inline">In Watchlist</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5 text-white/90" />
                    <span className="hidden md:inline">Watchlist</span>
                  </>
                )}
              </button>
            )}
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
            className="absolute left-2.5 sm:left-4 xl:left-6 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 hover:border-white/40 backdrop-blur-md text-white flex items-center justify-center shadow-[0_4px_20px_rgba(0,0,0,0.6)] transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Next featured movie"
            className="absolute right-2.5 sm:right-4 xl:right-6 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 hover:border-white/40 backdrop-blur-md text-white flex items-center justify-center shadow-[0_4px_20px_rgba(0,0,0,0.6)] transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* Lower-Right Slide Indicators */}
          <div
            className="absolute bottom-10 sm:bottom-12 right-5 sm:right-10 md:right-12 z-20 flex items-center gap-1.5 sm:gap-2"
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
                  aria-label={`Slide ${idx + 1}: ${item.title}`}
                  onClick={() => handleSelectIndex(idx)}
                  className="p-1 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-white/50 rounded cursor-pointer"
                >
                  <span
                    className={`block h-1.5 sm:h-2 rounded-full transition-all duration-300 ${
                      isActive
                        ? `w-6 sm:w-8 ${heroTheme.activeIndicatorGradient}`
                        : 'w-2 bg-white/35 hover:bg-white/70'
                    }`}
                    style={isActive ? { boxShadow: heroTheme.activeIndicatorShadow } : undefined}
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
