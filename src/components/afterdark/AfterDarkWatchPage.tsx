import React, { useState, useEffect } from 'react';
import { ArrowLeft, Play, ShieldAlert, Sparkles, Star, Clock, Calendar, Globe, Film, AlertCircle } from 'lucide-react';
import { AfterDarkItem } from '../../types/afterDark';
import { getAfterDarkItems } from '../../services/afterDarkService';
import { useTheme } from '../../context/ThemeContext';
import { CinverseLogo } from '../CinverseLogo';

interface AfterDarkWatchPageProps {
  itemId: string;
  onNavigateBack: () => void;
  onNavigateWatch: (id: string) => void;
}

export const AfterDarkWatchPage: React.FC<AfterDarkWatchPageProps> = ({
  itemId,
  onNavigateBack,
  onNavigateWatch
}) => {
  const [item, setItem] = useState<AfterDarkItem | null>(null);
  const [relatedItems, setRelatedItems] = useState<AfterDarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { theme } = useTheme();
  const isLight = theme === 'light';

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    getAfterDarkItems(false)
      .then((all) => {
        if (!mounted) return;
        const found = all.find((i) => i.id === itemId) || all[0] || null;
        setItem(found);
        setRelatedItems(all.filter((i) => i.id !== itemId && i.status === 'published'));
      })
      .catch((e) => {
        console.warn('Failed to load After Dark watch item:', e);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [itemId]);

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${isLight ? 'bg-[#FAF8FF]' : 'bg-[#07060B]'}`}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
          <span className="text-xs text-gray-400">Loading After Dark Cinema...</span>
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center p-6 text-center gap-4 ${isLight ? 'bg-[#FAF8FF] text-[#111216]' : 'bg-[#07060B] text-white'}`}>
        <AlertCircle className="w-12 h-12 text-[#7C3AED]" />
        <h2 className="text-2xl font-black">Video Not Found</h2>
        <p className="text-sm text-gray-400 max-w-md">The requested After Dark title could not be found or has been removed.</p>
        <button
          type="button"
          onClick={onNavigateBack}
          className="px-6 py-3 rounded-xl bg-[#7C3AED] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          Return to After Dark Catalog
        </button>
      </div>
    );
  }

  const embedUrl = item.convertedEmbedUrl || item.videoUrl || '';

  return (
    <div className={`min-h-screen pb-24 transition-colors duration-300 ${isLight ? 'bg-[#FAF8FF] text-[#111216]' : 'bg-[#07060B] text-white'}`}>
      {/* Top Header Navigation */}
      <div className={`sticky top-0 z-40 border-b backdrop-blur-md px-4 sm:px-8 py-3.5 flex items-center justify-between ${
        isLight ? 'bg-white/80 border-violet-100' : 'bg-[#0A0712]/80 border-white/10'
      }`}>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onNavigateBack}
            className={`min-h-[38px] px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
              isLight
                ? 'bg-white border-violet-200 text-[#3B0764] hover:bg-violet-50'
                : 'bg-[#140E26] border-[#8B5CF6]/30 text-white hover:bg-[#1E1535]'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to After Dark</span>
          </button>
          <CinverseLogo variant="auto" className="h-6 w-auto hidden sm:block" />
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-red-500/20 text-red-400 text-xs font-black flex items-center gap-1.5 border border-red-500/30">
            <ShieldAlert className="w-3.5 h-3.5" />
            18+ RESTRICTED CINEMA
          </span>
        </div>
      </div>

      {/* Main Watch Content Container */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 flex flex-col gap-8">
        {/* Responsive 16:9 FileHost Video Player */}
        <div className="flex flex-col gap-4">
          <div className="w-full aspect-video rounded-3xl overflow-hidden bg-black border border-white/20 shadow-[0_20px_60px_rgba(124,58,237,0.35)] relative">
            {embedUrl ? (
              <iframe
                src={embedUrl}
                title={item.title}
                className="w-full h-full border-0"
                allowFullScreen
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2 text-gray-400">
                <AlertCircle className="w-10 h-10 text-red-400" />
                <p className="text-sm">Video stream URL is unavailable or invalid.</p>
              </div>
            )}
          </div>
        </div>

        {/* Movie Info & Metadata */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Poster / Thumbnail */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <div className="aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 shadow-xl bg-gray-900">
              <img
                src={item.poster}
                alt={item.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Right Details */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#7C3AED] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-[0_0_15px_rgba(124,58,237,0.6)]">
                <ShieldAlert className="w-3.5 h-3.5" />
                18+
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#A78BFA]" />
                {item.releaseYear}
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#A78BFA]" />
                {item.duration}
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#A78BFA]" />
                {item.country} ({item.language})
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{item.title}</h1>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-gray-400 uppercase">Genres:</span>
              {(Array.isArray(item.genre) ? item.genre : [item.genre]).map((g) => (
                <span key={g} className="px-2.5 py-1 rounded-lg bg-violet-500/15 text-[#A78BFA] text-xs font-bold">
                  {g}
                </span>
              ))}
            </div>

            <div className={`p-5 rounded-2xl border ${isLight ? 'bg-white border-violet-100 shadow-sm' : 'bg-[#120D1A] border-white/10'}`}>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 mb-2">Synopsis</h3>
              <p className={`text-sm sm:text-base leading-relaxed ${isLight ? 'text-slate-700' : 'text-gray-200'}`}>
                {item.description || 'No synopsis provided for this After Dark release.'}
              </p>
            </div>
          </div>
        </div>

        {/* Related After Dark Titles */}
        {relatedItems.length > 0 && (
          <div className="pt-8 border-t border-white/10 flex flex-col gap-6">
            <h3 className="text-xl font-black flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#A78BFA]" />
              More After Dark Releases
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {relatedItems.map((rel) => (
                <div
                  key={rel.id}
                  onClick={() => onNavigateWatch(rel.id)}
                  className={`group rounded-2xl overflow-hidden border cursor-pointer transition-all hover:scale-[1.02] ${
                    isLight ? 'bg-white border-violet-200' : 'bg-[#120E18] border-white/10'
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden bg-gray-900 relative">
                    <img
                      src={rel.thumbnailUrl || rel.poster}
                      alt={rel.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shadow">
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </div>
                    </div>
                  </div>
                  <div className="p-3.5">
                    <h4 className="font-bold text-sm line-clamp-1 group-hover:text-[#A78BFA] transition-colors">{rel.title}</h4>
                    <div className="flex items-center gap-2 text-xs text-gray-400 mt-1">
                      <span>{rel.releaseYear}</span>
                      <span>•</span>
                      <span>{rel.duration}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
