import React from 'react';

/**
 * Soft lavender-white cinematic background with subtle diagonal film-strip
 * perforation bands and soft CINEVERSE purple edge accents.
 * Rendered strictly when theme === 'light' so Dark Mode remains independent.
 */
export const LightModeBackdrop: React.FC<{ zClass?: string }> = ({ zClass = '-z-10' }) => {
  return (
    <div
      aria-hidden="true"
      className={`cv-light-backdrop pointer-events-none fixed inset-0 ${zClass} overflow-hidden select-none bg-[#F6F4FC]`}
    >
      {/* Crisp off-white to soft lavender atmospheric base */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(155deg, #FAF8FF 0%, #F4F0FA 48%, #EDE7F7 100%)',
        }}
      />

      {/* Soft purple/lavender corner atmospheric blooms */}
      <div
        className="absolute -top-24 -right-24 w-[520px] h-[420px] rounded-full opacity-60"
        style={{
          background:
            'radial-gradient(circle, rgba(124, 58, 237, 0.14) 0%, rgba(139, 92, 246, 0.04) 48%, transparent 72%)',
        }}
      />
      <div
        className="absolute -bottom-32 -left-24 w-[560px] h-[460px] rounded-full opacity-65"
        style={{
          background:
            'radial-gradient(circle, rgba(139, 92, 246, 0.15) 0%, rgba(109, 40, 217, 0.04) 46%, transparent 72%)',
        }}
      />
      <div
        className="absolute -bottom-24 -right-16 w-[440px] h-[360px] rounded-full opacity-55"
        style={{
          background:
            'radial-gradient(circle, rgba(147, 51, 234, 0.11) 0%, transparent 70%)',
        }}
      />

      {/* Subtle diagonal cinematic film-strip vector ribbons */}
      <svg
        className="absolute inset-0 w-full h-full opacity-80"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="cvFilmSilverTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop offset="55%" stopColor="#E6DDF9" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id="cvFilmSilverBottom" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.18" />
            <stop offset="50%" stopColor="#E3DAF7" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.72" />
          </linearGradient>
          <pattern id="cvSprocketDots" width="38" height="24" patternUnits="userSpaceOnUse">
            <rect x="6" y="4" width="18" height="10" rx="2.5" fill="#7C3AED" fillOpacity="0.12" />
          </pattern>
        </defs>

        {/* Upper-right diagonal film strip */}
        <g transform="translate(860 -120) rotate(24)">
          <rect x="0" y="0" width="760" height="150" rx="14" fill="url(#cvFilmSilverTop)" />
          <rect x="0" y="8" width="760" height="18" fill="url(#cvSprocketDots)" />
          <rect x="0" y="124" width="760" height="18" fill="url(#cvSprocketDots)" />
          <line x1="0" y1="0" x2="760" y2="0" stroke="#DDD6FE" strokeOpacity="0.65" strokeWidth="1" />
          <line x1="0" y1="150" x2="760" y2="150" stroke="#7C3AED" strokeOpacity="0.18" strokeWidth="1" />
        </g>

        {/* Lower-left diagonal film strip */}
        <g transform="translate(-140 720) rotate(-18)">
          <rect x="0" y="0" width="740" height="146" rx="14" fill="url(#cvFilmSilverBottom)" />
          <rect x="0" y="8" width="740" height="18" fill="url(#cvSprocketDots)" />
          <rect x="0" y="120" width="740" height="18" fill="url(#cvSprocketDots)" />
          <line x1="0" y1="0" x2="740" y2="0" stroke="#DDD6FE" strokeOpacity="0.5" strokeWidth="1" />
        </g>

        {/* Lower-right subtle purple diagonal accent */}
        <g transform="translate(1040 810) rotate(-22)">
          <rect x="0" y="0" width="520" height="96" rx="12" fill="url(#cvFilmSilverBottom)" />
        </g>
      </svg>
    </div>
  );
};
