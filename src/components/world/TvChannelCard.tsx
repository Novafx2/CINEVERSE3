import React, { useEffect, useState } from 'react';
import { ExternalLink, Play, Tv } from 'lucide-react';
import { TvChannel, TvCountry } from '../../types/tvChannel';
import { resolveTvChannelDestination } from '../../utils/tvChannelLinks';
import { useTheme } from '../../context/ThemeContext';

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
  const { theme } = useTheme();
  const isLight = theme === 'light';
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
      className={`cv-tv-glass-card rounded-2xl overflow-hidden flex flex-col justify-between group min-w-0 ${
        !isPreview && destination.canEmbedInApp ? 'cursor-pointer' : ''
      }`}
      onClick={!isPreview && destination.canEmbedInApp ? handleCardAction : undefined}
    >
      {/* Top Broadcast Banner & Logo Frame */}
      <div>
        <div
          className={`relative h-24 sm:h-28 w-full px-3 pt-3 pb-2 flex items-center justify-between gap-2.5 overflow-hidden border-b ${
            isLight
              ? 'bg-[#F5F2FF] border-[#7C3AED]/15'
              : 'bg-[#0D0D12] border-white/10'
          }`}
        >
          {/* Framed Channel Logo (object-contain so wide/square logos never clip) */}
          <div
            className={`relative z-10 w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-xl border p-2 flex items-center justify-center shrink-0 ${
              isLight
                ? 'bg-white border-[#7C3AED]/20 shadow-sm'
                : 'bg-[#14141B] border-white/15'
            }`}
          >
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
              <div
                className={`w-full h-full rounded-lg flex flex-col items-center justify-center ${
                  isLight ? 'bg-[#F5F2FF] text-[#111216]' : 'bg-[#1A1A22] text-white'
                }`}
              >
                <Tv className={`w-5 h-5 mb-0.5 ${isLight ? 'text-[#7C3AED]' : 'text-[#8B5CF6]'}`} />
                <span className="text-[10px] font-extrabold tracking-wider">{monogram}</span>
              </div>
            )}
          </div>

          {/* Right Status Slot: Live Verified Badge ONLY when verified */}
          <div className="relative z-10 self-start flex flex-col items-end gap-1 min-w-0">
            {showLiveIndicator && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold tracking-wide ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                    : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Live</span>
              </span>
            )}
          </div>
        </div>

        {/* Channel Metadata */}
        <div className="p-3 sm:p-3.5 space-y-1.5 min-w-0">
          <h3
            className={`text-xs sm:text-sm font-bold transition-colors truncate ${
              isLight
                ? 'text-[#111216] group-hover:text-[#6D28D9]'
                : 'text-white group-hover:text-[#A78BFA]'
            }`}
          >
            {channel.name || 'Untitled Channel'}
          </h3>

          <div
            className={`text-[11px] font-medium truncate ${
              isLight ? 'text-[#565B68]' : 'text-white/65'
            }`}
          >
            {resolvedCountryName}
            {channel.category ? ` • ${channel.category}` : ''}
          </div>

          <p
            className={`text-[11px] sm:text-xs line-clamp-2 leading-relaxed min-h-[2.25rem] ${
              isLight ? 'text-[#4B505C]' : 'text-white/70'
            }`}
          >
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
          <div className="min-h-[44px] w-full rounded-xl px-3 py-2 text-[11px] font-semibold text-white/50 bg-[#1A1A22] border border-white/10 flex items-center justify-center text-center">
            Channel Link Pending
          </div>
        )}
      </div>
    </article>
  );
};
