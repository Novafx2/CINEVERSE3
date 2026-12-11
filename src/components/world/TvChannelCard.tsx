import React, { useEffect, useState } from 'react';
import { ExternalLink, Play, Tv } from 'lucide-react';
import { TvChannel, TvCountry } from '../../types/tvChannel';
import { resolveTvChannelDestination } from '../../utils/tvChannelLinks';

interface TvChannelCardProps {
  channel: TvChannel;
  country?: TvCountry | null;
  countryNameOverride?: string;
  onWatchChannel?: (channel: TvChannel) => void;
  isPreview?: boolean;
}

export const TvChannelCard: React.FC<TvChannelCardProps> = ({
  channel,
  country,
  countryNameOverride,
  onWatchChannel,
  isPreview = false
}) => {
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [channel.logoUrl]);

  const destination = resolveTvChannelDestination(channel);
  const resolvedCountryName = country?.name || countryNameOverride || 'International';
  const showLiveIndicator = Boolean(channel.liveVerified);
  const monogram = (channel.name || 'TV')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'TV';

  const handleCardAction = () => {
    if (isPreview) return;
    if (destination.canEmbedInApp && onWatchChannel) {
      onWatchChannel(channel);
    }
  };

  return (
    <article
      className={`cv-tv-glass-surface cv-tv-glass-card rounded-2xl overflow-hidden flex flex-col justify-between group min-w-0 ${
        !isPreview && destination.canEmbedInApp ? 'cursor-pointer' : ''
      }`}
      onClick={!isPreview && destination.canEmbedInApp ? handleCardAction : undefined}
    >
      {/* Top Broadcast Banner & Logo Frame */}
      <div>
        <div className="relative h-24 sm:h-28 w-full px-3 pt-3 pb-2 flex items-center justify-between gap-2.5 overflow-hidden bg-gradient-to-br from-[#0B234D]/80 via-[#071530]/90 to-[#040D20]/95 border-b border-sky-400/15">
          {/* Subtle Ambient Radial Highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 -right-8 w-28 h-28 rounded-full bg-sky-400/20 blur-2xl group-hover:bg-sky-400/30 transition-colors"
          />

          {/* Framed Channel Logo (object-contain so wide/square logos never clip) */}
          <div className="relative z-10 w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-xl bg-[#040B1B]/95 border border-sky-300/25 p-2 flex items-center justify-center shrink-0 shadow-[0_6px_18px_-6px_rgba(2,132,199,0.5)]">
            {channel.logoUrl && !logoFailed ? (
              <img
                src={channel.logoUrl}
                alt={`${channel.name} logo`}
                className="w-full h-full object-contain"
                loading="lazy"
                decoding="async"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <div className="w-full h-full rounded-lg bg-gradient-to-br from-sky-500/25 to-blue-700/25 flex flex-col items-center justify-center text-sky-200">
                <Tv className="w-5 h-5 mb-0.5 text-sky-300" />
                <span className="text-[10px] font-extrabold tracking-wider">{monogram}</span>
              </div>
            )}
          </div>

          {/* Right Status Slot: Live Verified Badge ONLY when verified */}
          <div className="relative z-10 self-start flex flex-col items-end gap-1 min-w-0">
            {showLiveIndicator && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold tracking-wide shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Live</span>
              </span>
            )}
          </div>
        </div>

        {/* Channel Metadata */}
        <div className="p-3 sm:p-3.5 space-y-1.5 min-w-0">
          <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-sky-300 transition-colors truncate">
            {channel.name || 'Untitled Channel'}
          </h3>

          <div className="text-[11px] font-medium text-sky-300/85 truncate">
            {resolvedCountryName}
            {channel.category ? ` • ${channel.category}` : ''}
          </div>

          <p className="text-[11px] sm:text-xs text-slate-300/90 line-clamp-2 leading-relaxed min-h-[2.25rem]">
            {channel.description || `Official television programming and live coverage from ${resolvedCountryName}.`}
          </p>
        </div>
      </div>

      {/* Watch Channel Action Button (Touch-friendly >=44px) */}
      <div className="px-3 sm:px-3.5 pb-3 sm:pb-3.5 pt-1">
        {isPreview ? (
          <div className="cv-tv-watch-btn min-h-[44px] w-full rounded-xl px-3 py-2 text-xs font-bold text-white flex items-center justify-center gap-1.5">
            <Play className="w-3.5 h-3.5 fill-white shrink-0" />
            <span>Watch Channel</span>
          </div>
        ) : destination.canEmbedInApp && onWatchChannel ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onWatchChannel(channel);
            }}
            className="cv-tv-watch-btn min-h-[44px] w-full rounded-xl px-3 py-2 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-white shrink-0" />
            <span className="truncate">Watch Channel</span>
          </button>
        ) : destination.primaryExternalUrl ? (
          <a
            href={destination.primaryExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="cv-tv-watch-btn min-h-[44px] w-full rounded-xl px-3 py-2 text-xs font-bold text-white flex items-center justify-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-white shrink-0" />
            <span className="truncate">Watch Channel</span>
            <ExternalLink className="w-3 h-3 opacity-85 shrink-0" />
          </a>
        ) : (
          <div className="min-h-[44px] w-full rounded-xl px-3 py-2 text-[11px] font-semibold text-slate-400 bg-white/5 border border-white/10 flex items-center justify-center text-center">
            Channel Link Pending
          </div>
        )}
      </div>
    </article>
  );
};
