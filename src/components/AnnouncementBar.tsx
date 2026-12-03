import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

export const AnnouncementBar: React.FC = () => {
  const [dismissed, setDismissed] = useState<boolean>(false);

  // Clear any previously persisted flag so existing visitors see the bar
  useEffect(() => {
    try {
      localStorage.removeItem('cineverse_announcement_dismissed_v1');
      localStorage.removeItem('cineverse_announcement_dismissed_v2');
    } catch {}
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
  };

  if (dismissed) return null;

  return (
    <div className="relative z-50 w-full px-3 py-2 bg-gradient-to-r from-[#141017]/75 via-[#09090D]/85 to-[#141017]/75 backdrop-blur-2xl border-b border-[#E50935]/40 shadow-[0_4px_30px_rgba(0,0,0,0.6),0_0_25px_rgba(229,9,53,0.3)] flex items-center justify-between transition-all duration-300">
      
      {/* Glossy Liquid Glass Highlight Reflection */}
      <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none" />

      {/* Centered Message Container */}
      <div className="flex-1 flex items-center justify-center gap-2 sm:gap-3 text-center px-6 overflow-hidden">
        {/* Authentic TeraBox Brand Logo Icon */}
        <div className="shrink-0 w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-gradient-to-br from-[#0065FF] to-[#0042B3] p-1 shadow-[0_0_12px_rgba(0,101,255,0.6)] flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-full h-full fill-white" aria-hidden="true">
            <path d="M4 4h16v16H4V4zm3 3v10h10V7H7zm2 2h6v6H9V9z" />
          </svg>
        </div>

        <p className="font-cinema uppercase tracking-wider text-[11px] sm:text-xs text-white font-bold truncate sm:whitespace-normal">
          <span className="text-white">📱 MOBILE USERS:</span> DOWNLOAD TERABOX APP TO WATCH MOVIES FOR FREE.{' '}
          <span className="text-white/40 mx-1.5">|</span>{' '}
          <span className="text-white">💻 DESKTOP USERS:</span> SIGN IN TO TERABOX WITH YOUR GOOGLE ACCOUNT FOR THE BEST VIEWING EXPERIENCE.
        </p>
      </div>

      {/* Close Button */}
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Close announcement"
        className="shrink-0 w-7 h-7 flex items-center justify-center rounded-lg bg-white/5 hover:bg-[#E50935] text-white/80 hover:text-white transition-all border border-white/10 hover:border-[#E50935]/60 shadow-sm"
      >
        <X className="w-4 h-4" />
      </button>

    </div>
  );
};
