import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ExternalLink, Radio, Tv, X } from 'lucide-react';
import { TvChannel, TvCountry } from '../../types/tvChannel';
import { resolveTvChannelDestination } from '../../utils/tvChannelLinks';
import { CountryFlag } from '../CountryFlag';

interface TvChannelPlayerModalProps {
  channel: TvChannel | null;
  country?: TvCountry | null;
  onClose: () => void;
}

export const TvChannelPlayerModal: React.FC<TvChannelPlayerModalProps> = ({
  channel,
  country,
  onClose
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  const destination = channel ? resolveTvChannelDestination(channel) : null;

  useEffect(() => {
    setStreamError(null);
    setLogoFailed(false);
  }, [channel?.id]);

  useEffect(() => {
    if (!channel) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [channel, onClose]);

  useEffect(() => {
    if (!channel || !destination || destination.kind !== 'hls_or_video' || !destination.embedUrl) {
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    let hls: Hls | null = null;
    if (destination.directStreamType === 'hls' && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.loadSource(destination.embedUrl);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setStreamError('Live HLS stream could not load in the embedded player. Use Open on YouTube below.');
        }
      });
    } else {
      videoEl.src = destination.embedUrl;
    }

    return () => {
      if (hls) {
        hls.destroy();
      }
    };
  }, [channel, destination]);

  if (!channel || !destination) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#020612]/88 backdrop-blur-xl animate-fadeIn"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${channel.name} TV Player`}
    >
      <div
        className="cv-tv-glass-surface cv-tv-glass-hero w-full max-w-4xl rounded-3xl overflow-hidden text-white shadow-2xl flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-sky-400/20 flex items-center justify-between gap-3 bg-[#040D22]/85">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#07142E] border border-sky-400/30 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
              {channel.logoUrl && !logoFailed ? (
                <img
                  src={channel.logoUrl}
                  alt={channel.name}
                  className="w-full h-full object-contain"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <Tv className="w-5 h-5 text-sky-400" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-white truncate">
                  {channel.name}
                </h2>
                {channel.liveVerified && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Live</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-sky-200/80 mt-0.5 truncate">
                {country && (
                  <span className="inline-flex items-center gap-1.5">
                    {country.flagUrl ? (
                      <img
                        src={country.flagUrl}
                        alt={country.name}
                        className="w-4 h-3 rounded-[2px] object-cover"
                      />
                    ) : country.countryCode ? (
                      <CountryFlag code={country.countryCode} name={country.name} className="w-4 h-3 rounded-[2px]" />
                    ) : null}
                    <span>{country.name}</span>
                  </span>
                )}
                {channel.category && (
                  <>
                    <span className="text-white/30">•</span>
                    <span>{channel.category}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close channel player"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white/80 hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Embedded Player Area */}
        <div className="relative aspect-video w-full bg-black overflow-hidden">
          {destination.kind === 'youtube_embed' && destination.embedUrl ? (
            <iframe
              src={destination.embedUrl}
              title={`${channel.name} Live Stream`}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : destination.kind === 'hls_or_video' && destination.embedUrl ? (
            <>
              <video
                ref={videoRef}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain bg-black"
                onError={() =>
                  setStreamError('Unable to play this stream directly inside the browser. Open on YouTube below.')
                }
              />
              {streamError && (
                <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center p-6 text-center gap-3">
                  <Radio className="w-8 h-8 text-sky-400" />
                  <p className="text-sm text-slate-200 max-w-md">{streamError}</p>
                </div>
              )}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#06142E] to-[#030917] gap-4">
              <div className="w-16 h-16 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                <Tv className="w-8 h-8 text-sky-300" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h3 className="text-base font-bold text-white">{channel.name} Official Broadcast</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {channel.description || `Open ${channel.name}'s official channel to watch live broadcasts and programmes.`}
                </p>
              </div>
              {destination.primaryExternalUrl && (
                <a
                  href={destination.primaryExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cv-tv-watch-btn min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-2"
                >
                  <span>Watch on YouTube</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Footer Info & External Destinations */}
        <div className="px-4 sm:px-6 py-4 bg-[#040D22]/90 border-t border-sky-400/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-300 line-clamp-2 max-w-2xl leading-relaxed">
            {channel.description || `${channel.name} official television channel broadcast.`}
          </p>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {destination.youtubeLiveUrl && (
              <a
                href={destination.youtubeLiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="cv-tv-watch-btn min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-2"
              >
                <span>Open Live Stream</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {destination.youtubeChannelUrl && (
              <a
                href={destination.youtubeChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-sky-400/30 text-xs font-semibold text-sky-100 inline-flex items-center gap-2 transition-colors"
              >
                <span>YouTube Channel</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
