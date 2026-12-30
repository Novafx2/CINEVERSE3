import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Bell, Film, Home } from 'lucide-react';
import { MovieItem } from '../types/movie';
import { useTheme } from '../context/ThemeContext';
import { useMembership } from '../context/MembershipContext';
import { LightModeBackdrop } from './LightModeBackdrop';
import { WatchHeader } from './watch/WatchHeader';
import { WatchPlayer } from './watch/WatchPlayer';
import { WatchInfoPanel } from './watch/WatchInfoPanel';
import { WatchComments } from './watch/WatchComments';
import { RecommendedSidebar } from './watch/RecommendedSidebar';
import { isMovieUnreleased } from '../services/movieAvailabilityService';
import { NotifyMeButton } from './NotifyMeButton';
import { getMovieCanonicalPath } from '../data/seoKeywords';

interface WatchPageProps {
  movie: MovieItem | null;
  allMovies: MovieItem[];
  isLoading: boolean;
  initialSeasonIdx?: number;
  initialEpisodeIdx?: number;
  onEpisodeChange: (seasonIdx: number, episodeIdx: number) => void;
  onNavigateHome: () => void;
  onNavigatePath: (path: string) => void;
  onWatchMovie: (movie: MovieItem) => void;
  onOpenMovieDetails: (movie: MovieItem) => void;
  onSearchSubmit: (query: string) => void;
}

export const WatchPage: React.FC<WatchPageProps> = ({
  movie,
  allMovies,
  isLoading,
  initialSeasonIdx = 0,
  initialEpisodeIdx = 0,
  onEpisodeChange,
  onNavigateHome,
  onNavigatePath,
  onWatchMovie,
  onOpenMovieDetails,
  onSearchSubmit
}) => {
  const { theme } = useTheme();
  const { shouldShowAdsForMovie } = useMembership();
  const isLight = theme === 'light';
  const adsEnabled = movie ? shouldShowAdsForMovie(movie.id) : false;
  const [isTheaterMode, setIsTheaterMode] = useState(false);
  const [uiSubscribed, setUiSubscribed] = useState(false);
  const [subscribeNotice, setSubscribeNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!subscribeNotice) return;
    const t = setTimeout(() => setSubscribeNotice(null), 2600);
    return () => clearTimeout(t);
  }, [subscribeNotice]);

  const handleToggleUiSubscribe = useCallback(() => {
    setUiSubscribed((prev) => {
      const next = !prev;
      setSubscribeNotice(
        next
          ? 'Subscribed to CINEVERSE Movies channel showcase'
          : 'Removed channel subscription badge'
      );
      return next;
    });
  }, []);

  const handleToggleTheater = useCallback(() => {
    setIsTheaterMode((prev) => !prev);
  }, []);

  const handleSeeAllMovies = useCallback(() => {
    onNavigatePath('/movies');
  }, [onNavigatePath]);

  return (
    <div
      data-ads-enabled={movie ? String(adsEnabled) : undefined}
      className={`cv-watch-page relative min-h-screen flex flex-col selection:bg-[#7C3AED] selection:text-white overflow-x-clip transition-colors duration-300 ${
        isLight ? 'bg-[#F6F4FC] text-[#111216]' : 'bg-[#07060B] text-white'
      }`}
    >
      {/* Background Texture: Light Mode Pearl Film-Strip vs VIP Dark Mode Charcoal-Purple Texture */}
      {isLight ? (
        <LightModeBackdrop zClass="z-0" />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#07060B]"
        >
          <img
            src="/assets/aistudio/OO_4d546f7f.jpg"
            alt=""
            decoding="async"
            className="w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10, 7, 18, 0.66) 0%, rgba(7, 6, 11, 0.72) 50%, rgba(7, 6, 11, 0.78) 100%)'
            }}
          />
        </div>
      )}

      <WatchHeader
        movies={allMovies}
        onNavigateHome={onNavigateHome}
        onWatchMovie={onWatchMovie}
        onOpenMovieDetails={onOpenMovieDetails}
        onSearchSubmit={onSearchSubmit}
        uiSubscribed={uiSubscribed}
        onToggleUiSubscribe={handleToggleUiSubscribe}
      />

      {subscribeNotice && (
        <div className="relative z-10 max-w-[1520px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3">
          <div
            className={`px-4 py-2.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 shadow-lg ${
              isLight
                ? 'bg-white/95 border-[#7C3AED]/30 text-[#111216]'
                : 'cv-glass-panel-subtle border-[#8B5CF6]/35 text-white/95'
            }`}
          >
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#7C3AED] shrink-0" />
              <span>{subscribeNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setSubscribeNotice(null)}
              className={`underline font-bold cursor-pointer transition-colors shrink-0 ${
                isLight ? 'text-[#6D28D9] hover:text-[#111216]' : 'text-[#A78BFA] hover:text-white'
              }`}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="relative z-10 max-w-[1520px] w-full mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-24 lg:pb-12 flex-1">
        {/* Top Watch Navigation Bar with Back to Home Button */}
        <div className="flex items-center justify-between gap-3 mb-3 sm:mb-4">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                onNavigateHome();
              }
            }}
            className={`inline-flex items-center gap-2.5 min-h-[44px] sm:min-h-[40px] pl-2.5 pr-4 py-1.5 rounded-full border text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] active:scale-[0.98] ${
              isLight
                ? 'bg-white hover:bg-[#F5F2FF] border-[#7C3AED]/45 hover:border-[#7C3AED] text-[#111216] shadow-[0_6px_18px_-8px_rgba(124,58,237,0.22)]'
                : 'bg-[#120E1D]/95 hover:bg-[#1B142B] border-[#8B5CF6]/55 hover:border-[#8B5CF6] text-white shadow-[0_6px_20px_-6px_rgba(124,58,237,0.45)]'
            }`}
          >
            <span className="w-7 h-7 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shrink-0">
              <Home className="w-3.5 h-3.5" />
            </span>
            <span>Back to Home</span>
          </a>

          {movie && (
            <div
              className={`hidden sm:flex items-center gap-2 min-w-0 text-xs ${
                isLight ? 'text-[#565B68]' : 'text-white/65'
              }`}
            >
              <span
                className={`truncate max-w-[260px] md:max-w-[380px] font-medium ${
                  isLight ? 'text-[#111216]' : 'text-white/80'
                }`}
              >
                {movie.title}
              </span>
              {movie.releaseYear && (
                <>
                  <span aria-hidden="true" className={isLight ? 'text-slate-400' : 'text-white/35'}>
                    ·
                  </span>
                  <span className={`tabular-nums font-bold shrink-0 ${isLight ? 'text-[#6D28D9]' : 'text-[#A78BFA]'}`}>
                    {movie.releaseYear}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {isLoading && !movie && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8">
            <div className="lg:col-span-8 flex flex-col gap-5">
              <div
                className={`w-full aspect-[4/3] sm:aspect-[16/10] md:aspect-video landscape:aspect-video min-h-[280px] sm:min-h-[360px] md:min-h-0 landscape:min-h-0 rounded-xl sm:rounded-2xl animate-pulse ${
                  isLight ? 'bg-slate-200/85' : 'cv-glass-panel'
                }`}
              />
              <div
                className={`h-8 w-2/3 rounded-xl animate-pulse ${
                  isLight ? 'bg-slate-200/85' : 'cv-glass-panel-subtle'
                }`}
              />
              <div
                className={`h-28 w-full rounded-2xl animate-pulse ${
                  isLight ? 'bg-slate-200/85' : 'cv-glass-panel'
                }`}
              />
              <div
                className={`h-60 w-full rounded-2xl animate-pulse ${
                  isLight ? 'bg-slate-200/85' : 'cv-glass-panel'
                }`}
              />
            </div>
            <div className="lg:col-span-4">
              <div
                className={`h-[520px] w-full rounded-2xl animate-pulse ${
                  isLight ? 'bg-slate-200/85' : 'cv-glass-panel'
                }`}
              />
            </div>
          </div>
        )}

        {!isLoading && !movie && (
          <div
            className={`max-w-xl mx-auto py-16 sm:py-20 px-4 text-center flex flex-col items-center gap-4 rounded-3xl ${
              isLight ? 'bg-white/95 border border-slate-200 text-[#111216] shadow-xl' : 'cv-ref-glass-card'
            }`}
          >
            <div className="w-16 h-16 rounded-2xl bg-[#7C3AED]/15 border border-[#8B5CF6]/40 flex items-center justify-center">
              <Film className="w-8 h-8 text-[#8B5CF6]" />
            </div>
            <h1 className={`text-2xl sm:text-3xl font-extrabold ${isLight ? 'text-[#111216]' : 'text-white'}`}>
              Title Not Found
            </h1>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-[#565B68]' : 'text-white/70'}`}>
              We could not locate this movie or TV series in the CINEVERSE catalog.
            </p>
            <div className="flex items-center gap-3 flex-wrap justify-center pt-2">
              <button
                type="button"
                onClick={onNavigateHome}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Home</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigatePath('/movies')}
                className={`min-h-[44px] px-5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer ${
                  isLight
                    ? 'border-[#7C3AED]/25 bg-[#F5F2FF] hover:bg-[#EDE9FE] text-[#111216]'
                    : 'border-white/20 bg-[#120F1C] hover:bg-[#1B1629] text-white'
                }`}
              >
                Browse Movies
              </button>
            </div>
          </div>
        )}

        {movie && isMovieUnreleased(movie) && (
          <div
            data-testid="watch-page-unreleased-guard"
            className={`max-w-3xl mx-auto rounded-3xl border p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-center sm:items-start shadow-2xl ${
              isLight
                ? 'bg-white/95 border-[#7C3AED]/25 text-[#111216]'
                : 'cv-ref-glass-card border-[#8B5CF6]/40 text-white'
            }`}
          >
            {movie.posterUrl ? (
              <img
                src={movie.posterUrl}
                alt={movie.title}
                className="w-40 sm:w-48 aspect-[2/3] object-cover rounded-2xl border border-white/15 shadow-lg shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-40 sm:w-48 aspect-[2/3] rounded-2xl bg-[#1C1430] border border-[#8B5CF6]/35 flex items-center justify-center shrink-0">
                <Film className="w-10 h-10 text-[#A78BFA]" />
              </div>
            )}

            <div className="flex-1 flex flex-col gap-3 text-center sm:text-left">
              <div className="inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 py-1 rounded-full bg-[#7C3AED]/20 border border-[#8B5CF6]/45 text-[11px] font-bold uppercase tracking-wider text-[#C4B5FD] w-fit mx-auto sm:mx-0">
                <Bell className="w-3.5 h-3.5" />
                <span>
                  Coming Soon{movie.releaseDate ? ` · ${movie.releaseDate}` : movie.releaseYear ? ` · ${movie.releaseYear}` : ''}
                </span>
              </div>

              <h1 className={`text-2xl sm:text-3xl font-extrabold leading-tight ${isLight ? 'text-[#111216]' : 'text-white'}`}>
                {movie.title}
              </h1>

              {movie.synopsis && (
                <p className={`text-sm leading-relaxed line-clamp-4 ${isLight ? 'text-slate-600' : 'text-white/75'}`}>
                  {movie.synopsis}
                </p>
              )}

              <p className={`text-xs font-medium ${isLight ? 'text-[#5B21B6]' : 'text-violet-200/90'}`}>
                This movie is not available to stream yet. Subscribe below to get notified the moment Watch Now unlocks on CINEVERSE.
              </p>

              <div className="pt-1 flex flex-col sm:flex-row items-center sm:items-start gap-3">
                <NotifyMeButton movie={movie} size="default" showConfirmation />
              </div>

              <div className="pt-2 flex items-center justify-center sm:justify-start gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => onNavigatePath(getMovieCanonicalPath(movie))}
                  className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    isLight
                      ? 'border-[#7C3AED]/25 bg-[#F5F2FF] hover:bg-[#EDE9FE] text-[#111216]'
                      : 'border-white/20 bg-white/5 hover:bg-white/10 text-white'
                  }`}
                >
                  View Details
                </button>
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    isLight
                      ? 'border-slate-300 bg-white hover:bg-slate-50 text-[#111216]'
                      : 'border-white/15 bg-white/5 hover:bg-white/10 text-white/85'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Home</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {movie && !isMovieUnreleased(movie) && (
          <>
            {isTheaterMode ? (
              <div className="flex flex-col gap-5 sm:gap-6">
                <WatchPlayer
                  key={movie.id}
                  movie={movie}
                  seasonIdx={initialSeasonIdx}
                  episodeIdx={initialEpisodeIdx}
                  onEpisodeChange={onEpisodeChange}
                  isTheaterMode={isTheaterMode}
                  onToggleTheaterMode={handleToggleTheater}
                  onNavigatePath={onNavigatePath}
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
                  <div className="lg:col-span-8 flex flex-col gap-5 sm:gap-6 min-w-0">
                    <WatchInfoPanel
                      movie={movie}
                      seasonIdx={initialSeasonIdx}
                      episodeIdx={initialEpisodeIdx}
                      uiSubscribed={uiSubscribed}
                      onToggleUiSubscribe={handleToggleUiSubscribe}
                      onNavigatePath={onNavigatePath}
                    />
                    <WatchComments movieId={movie.id} />
                  </div>

                  <div className="lg:col-span-4 min-w-0">
                    <RecommendedSidebar
                      currentMovie={movie}
                      allMovies={allMovies}
                      onWatchMovie={onWatchMovie}
                      onSeeAll={handleSeeAllMovies}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
                <div className="lg:col-span-8 flex flex-col gap-5 sm:gap-6 min-w-0">
                  <WatchPlayer
                    key={movie.id}
                    movie={movie}
                    seasonIdx={initialSeasonIdx}
                    episodeIdx={initialEpisodeIdx}
                    onEpisodeChange={onEpisodeChange}
                    isTheaterMode={isTheaterMode}
                    onToggleTheaterMode={handleToggleTheater}
                    onNavigatePath={onNavigatePath}
                  />

                  <WatchInfoPanel
                    movie={movie}
                    seasonIdx={initialSeasonIdx}
                    episodeIdx={initialEpisodeIdx}
                    uiSubscribed={uiSubscribed}
                    onToggleUiSubscribe={handleToggleUiSubscribe}
                    onNavigatePath={onNavigatePath}
                  />

                  <WatchComments movieId={movie.id} />
                </div>

                <div className="lg:col-span-4 min-w-0">
                  <RecommendedSidebar
                    currentMovie={movie}
                    allMovies={allMovies}
                    onWatchMovie={onWatchMovie}
                    onSeeAll={handleSeeAllMovies}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
