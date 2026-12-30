import React from 'react';
import { X } from 'lucide-react';
import { MovieItem, StreamingConfig } from '../../types/movie';
import { WatchPlayer } from '../watch/WatchPlayer';
import { useTheme } from '../../context/ThemeContext';

interface AdminStreamPreviewModalProps {
  movie: MovieItem | null;
  onClose: () => void;
  initialSeasonIdx?: number;
  initialEpisodeIdx?: number;
  previewStreamingConfig?: StreamingConfig | null;
}

export const AdminStreamPreviewModal: React.FC<AdminStreamPreviewModalProps> = ({
  movie,
  onClose,
  initialSeasonIdx = 0,
  initialEpisodeIdx = 0,
  previewStreamingConfig
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  if (!movie) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 font-inter"
      role="dialog"
      aria-modal="true"
      aria-label={`Stream preview for ${movie.title}`}
    >
      <div
        className={`w-full max-w-4xl border rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-2xl ${
          isLight
            ? 'bg-white border-slate-200 text-[#0F172A]'
            : 'bg-[#0D101B] border-[#6366F1]/25 text-white'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className={`text-sm sm:text-base font-bold font-space-grotesk truncate ${isLight ? 'text-[#0F172A]' : 'text-white'}`}>
              Stream Preview: {movie.title}
            </h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Admin CMS playback verification preview
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-100 hover:bg-[#8B5CF6] text-slate-700 hover:text-white'
                : 'bg-white/10 hover:bg-[#8B5CF6] text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <WatchPlayer
          movie={movie}
          seasonIdx={initialSeasonIdx}
          episodeIdx={initialEpisodeIdx}
          previewStreamingConfig={previewStreamingConfig}
          isTestPreview={true}
        />
      </div>
    </div>
  );
};
