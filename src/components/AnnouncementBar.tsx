import React from 'react';

export const AnnouncementBar: React.FC = () => {
  return (
    <div className="relative z-50 w-full px-3 py-1.5 sm:py-2 bg-gradient-to-r from-[#141017]/70 via-[#09090D]/80 to-[#141017]/70 backdrop-blur-2xl border-b border-[#E50935]/30 shadow-[0_4px_25px_rgba(0,0,0,0.5),0_0_20px_rgba(229,9,53,0.2)] flex items-center justify-center transition-all duration-300">
      
      {/* Glossy Liquid Glass Highlight Reflection */}
      <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/35 to-transparent pointer-events-none" />

      {/* Centered Slim Cinematic Message */}
      <div className="w-full max-w-7xl mx-auto px-4 text-center">
        <p className="font-cinema uppercase tracking-[0.06em] text-[13px] sm:text-[14px] md:text-[15px] text-white font-normal leading-tight">
          📱 MOBILE USERS: DOWNLOAD TERABOX APP TO WATCH MOVIES FOR FREE.{' '}
          <span className="text-white/40 mx-2">|</span>{' '}
          💻 DESKTOP USERS: SIGN IN TO TERABOX WITH YOUR GOOGLE ACCOUNT FOR THE BEST VIEWING EXPERIENCE.
        </p>
      </div>

    </div>
  );
};
