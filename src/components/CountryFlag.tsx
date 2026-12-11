import React from 'react';

interface CountryFlagProps {
  code: string;
  name?: string;
  className?: string;
}

/**
 * Reliable, crisp inline SVG flags for all 20 supported CINEVERSE countries.
 * Avoids OS-dependent Unicode emoji font issues (such as Linux rendering "PK"/"IN" letters).
 */
export const CountryFlag: React.FC<CountryFlagProps> = ({
  code,
  name,
  className = 'w-7 h-5 rounded-[4px] shrink-0 overflow-hidden shadow-sm ring-1 ring-white/20'
}) => {
  const upper = (code || '').toUpperCase().trim();
  const label = name ? `${name} flag` : `${upper} flag`;

  const renderFlagContent = () => {
    switch (upper) {
      case 'PK': // Pakistan
        return (
          <>
            <rect width="36" height="24" fill="#01411C" />
            <rect width="9" height="24" fill="#FFFFFF" />
            <circle cx="23.5" cy="12" r="6" fill="#FFFFFF" />
            <circle cx="25.2" cy="10.7" r="5" fill="#01411C" />
            <polygon
              points="26.5,7.2 27.2,9.1 29.2,9.1 27.6,10.3 28.2,12.2 26.5,11 24.8,12.2 25.4,10.3 23.8,9.1 25.8,9.1"
              fill="#FFFFFF"
            />
          </>
        );

      case 'IN': // India
        return (
          <>
            <rect width="36" height="8" y="0" fill="#FF9933" />
            <rect width="36" height="8" y="8" fill="#FFFFFF" />
            <rect width="36" height="8" y="16" fill="#138808" />
            <circle cx="18" cy="12" r="3.1" fill="none" stroke="#000080" strokeWidth="0.7" />
            <circle cx="18" cy="12" r="0.6" fill="#000080" />
            <g stroke="#000080" strokeWidth="0.45">
              <line x1="18" y1="9.1" x2="18" y2="14.9" />
              <line x1="15.1" y1="12" x2="20.9" y2="12" />
              <line x1="15.9" y1="9.9" x2="20.1" y2="14.1" />
              <line x1="20.1" y1="9.9" x2="15.9" y2="14.1" />
            </g>
          </>
        );

      case 'FR': // France
        return (
          <>
            <rect width="12" height="24" x="0" fill="#0055A4" />
            <rect width="12" height="24" x="12" fill="#FFFFFF" />
            <rect width="12" height="24" x="24" fill="#EF4135" />
          </>
        );

      case 'KR': // South Korea
        return (
          <>
            <rect width="36" height="24" fill="#FFFFFF" />
            {/* Taegeuk */}
            <circle cx="18" cy="12" r="5" fill="#C60C30" />
            <path d="M13,12 A5,5 0 0,0 23,12 A2.5,2.5 0 0,0 18,12 A2.5,2.5 0 0,1 13,12 Z" fill="#003478" />
            {/* Trigram accents */}
            <g stroke="#111111" strokeWidth="1.05" strokeLinecap="butt">
              <line x1="7" y1="6.5" x2="10.2" y2="4.1" />
              <line x1="7.9" y1="7.7" x2="11.1" y2="5.3" />
              <line x1="8.8" y1="8.9" x2="12" y2="6.5" />

              <line x1="24" y1="6.5" x2="27.2" y2="8.9" />
              <line x1="24.9" y1="5.3" x2="28.1" y2="7.7" />
              <line x1="25.8" y1="4.1" x2="29" y2="6.5" />

              <line x1="7" y1="17.5" x2="10.2" y2="19.9" />
              <line x1="7.9" y1="16.3" x2="11.1" y2="18.7" />
              <line x1="8.8" y1="15.1" x2="12" y2="17.5" />

              <line x1="24" y1="17.5" x2="27.2" y2="15.1" />
              <line x1="24.9" y1="18.7" x2="28.1" y2="16.3" />
              <line x1="25.8" y1="19.9" x2="29" y2="17.5" />
            </g>
          </>
        );

      case 'JP': // Japan
        return (
          <>
            <rect width="36" height="24" fill="#FFFFFF" />
            <circle cx="18" cy="12" r="6" fill="#BC002D" />
          </>
        );

      case 'US': // United States
        return (
          <>
            <rect width="36" height="24" fill="#B22234" />
            <rect width="36" height="2.2" y="2.2" fill="#FFFFFF" />
            <rect width="36" height="2.2" y="6.6" fill="#FFFFFF" />
            <rect width="36" height="2.2" y="11" fill="#FFFFFF" />
            <rect width="36" height="2.2" y="15.4" fill="#FFFFFF" />
            <rect width="36" height="2.2" y="19.8" fill="#FFFFFF" />
            <rect width="16" height="13.2" fill="#3C3B6E" />
            <g fill="#FFFFFF">
              <circle cx="3" cy="2.6" r="0.7" />
              <circle cx="6.5" cy="2.6" r="0.7" />
              <circle cx="10" cy="2.6" r="0.7" />
              <circle cx="13.5" cy="2.6" r="0.7" />
              <circle cx="4.7" cy="5.2" r="0.7" />
              <circle cx="8.2" cy="5.2" r="0.7" />
              <circle cx="11.7" cy="5.2" r="0.7" />
              <circle cx="3" cy="7.8" r="0.7" />
              <circle cx="6.5" cy="7.8" r="0.7" />
              <circle cx="10" cy="7.8" r="0.7" />
              <circle cx="13.5" cy="7.8" r="0.7" />
              <circle cx="4.7" cy="10.4" r="0.7" />
              <circle cx="8.2" cy="10.4" r="0.7" />
              <circle cx="11.7" cy="10.4" r="0.7" />
            </g>
          </>
        );

      case 'GB': // United Kingdom
        return (
          <>
            <rect width="36" height="24" fill="#012169" />
            <path d="M0,0 L36,24 M36,0 L0,24" stroke="#FFFFFF" strokeWidth="4.2" />
            <path d="M0,0 L36,24 M36,0 L0,24" stroke="#C8102E" strokeWidth="2.2" />
            <rect x="14.5" y="0" width="7" height="24" fill="#FFFFFF" />
            <rect x="0" y="8.5" width="36" height="7" fill="#FFFFFF" />
            <rect x="15.9" y="0" width="4.2" height="24" fill="#C8102E" />
            <rect x="0" y="9.9" width="36" height="4.2" fill="#C8102E" />
          </>
        );

      case 'TR': // Turkey
        return (
          <>
            <rect width="36" height="24" fill="#E30A17" />
            <circle cx="14.5" cy="12" r="6" fill="#FFFFFF" />
            <circle cx="16.2" cy="12" r="4.8" fill="#E30A17" />
            <polygon
              points="23.5,9.3 24.3,11.2 26.3,11.2 24.7,12.4 25.3,14.3 23.5,13.1 21.7,14.3 22.3,12.4 20.7,11.2 22.7,11.2"
              fill="#FFFFFF"
            />
          </>
        );

      case 'ES': // Spain
        return (
          <>
            <rect width="36" height="6" y="0" fill="#AA151B" />
            <rect width="36" height="12" y="6" fill="#F1BF00" />
            <rect width="36" height="6" y="18" fill="#AA151B" />
            <rect x="8.5" y="9" width="3.8" height="5.5" rx="1" fill="#AA151B" />
            <rect x="9.3" y="8" width="2.2" height="1.4" fill="#C89B12" />
          </>
        );

      case 'DE': // Germany
        return (
          <>
            <rect width="36" height="8" y="0" fill="#111111" />
            <rect width="36" height="8" y="8" fill="#DD0000" />
            <rect width="36" height="8" y="16" fill="#FFCE00" />
          </>
        );

      case 'IT': // Italy
        return (
          <>
            <rect width="12" height="24" x="0" fill="#009246" />
            <rect width="12" height="24" x="12" fill="#FFFFFF" />
            <rect width="12" height="24" x="24" fill="#CE2B37" />
          </>
        );

      case 'CN': // China
        return (
          <>
            <rect width="36" height="24" fill="#DE2910" />
            <polygon
              points="6.5,4.2 7.4,6.9 10.2,6.9 7.9,8.5 8.8,11.2 6.5,9.5 4.2,11.2 5.1,8.5 2.8,6.9 5.6,6.9"
              fill="#FFDE00"
            />
            <g fill="#FFDE00">
              <circle cx="12.2" cy="4.2" r="0.85" />
              <circle cx="14" cy="6.4" r="0.85" />
              <circle cx="14" cy="9.2" r="0.85" />
              <circle cx="12.2" cy="11.2" r="0.85" />
            </g>
          </>
        );

      case 'BR': // Brazil
        return (
          <>
            <rect width="36" height="24" fill="#009C3B" />
            <polygon points="18,3 33,12 18,21 3,12" fill="#FFDF00" />
            <circle cx="18" cy="12" r="4.8" fill="#002776" />
            <path d="M13.5,11.2 Q18,13 22.6,12.2" fill="none" stroke="#FFFFFF" strokeWidth="1" />
          </>
        );

      case 'MX': // Mexico
        return (
          <>
            <rect width="12" height="24" x="0" fill="#006847" />
            <rect width="12" height="24" x="12" fill="#FFFFFF" />
            <rect width="12" height="24" x="24" fill="#CE1126" />
            <circle cx="18" cy="12" r="2.6" fill="#8B5A2B" />
            <path d="M15.8,13.5 Q18,15.5 20.2,13.5" fill="none" stroke="#006847" strokeWidth="0.9" />
          </>
        );

      case 'CA': // Canada
        return (
          <>
            <rect width="9" height="24" x="0" fill="#FF0000" />
            <rect width="18" height="24" x="9" fill="#FFFFFF" />
            <rect width="9" height="24" x="27" fill="#FF0000" />
            <polygon
              points="18,5.2 19.6,8.8 22.4,8.2 21,11.2 23.4,12.6 20.4,13.6 20.8,15.6 18.6,14.8 18.6,18.6 17.4,18.6 17.4,14.8 15.2,15.6 15.6,13.6 12.6,12.6 15,11.2 13.6,8.2 16.4,8.8"
              fill="#FF0000"
            />
          </>
        );

      case 'AU': // Australia
        return (
          <>
            <rect width="36" height="24" fill="#00008B" />
            <rect width="16" height="12" fill="#012169" />
            <path d="M0,0 L16,12 M16,0 L0,12" stroke="#FFFFFF" strokeWidth="2.2" />
            <path d="M0,0 L16,12 M16,0 L0,12" stroke="#C8102E" strokeWidth="1" />
            <rect x="6.5" y="0" width="3" height="12" fill="#FFFFFF" />
            <rect x="0" y="4.5" width="16" height="3" fill="#FFFFFF" />
            <rect x="7.1" y="0" width="1.8" height="12" fill="#C8102E" />
            <rect x="0" y="5.1" width="16" height="1.8" fill="#C8102E" />
            <g fill="#FFFFFF">
              <circle cx="8" cy="17.5" r="1.5" />
              <circle cx="26" cy="6" r="1.1" />
              <circle cx="29.5" cy="10.5" r="1.1" />
              <circle cx="24" cy="12" r="1.1" />
              <circle cx="27" cy="17.5" r="1.1" />
            </g>
          </>
        );

      case 'EG': // Egypt
        return (
          <>
            <rect width="36" height="8" y="0" fill="#CE1126" />
            <rect width="36" height="8" y="8" fill="#FFFFFF" />
            <rect width="36" height="8" y="16" fill="#111111" />
            <polygon points="18,9.2 19.8,11.5 18.8,14.6 17.2,14.6 16.2,11.5" fill="#C09300" />
          </>
        );

      case 'NG': // Nigeria
        return (
          <>
            <rect width="12" height="24" x="0" fill="#008751" />
            <rect width="12" height="24" x="12" fill="#FFFFFF" />
            <rect width="12" height="24" x="24" fill="#008751" />
          </>
        );

      case 'TH': // Thailand
        return (
          <>
            <rect width="36" height="4" y="0" fill="#A51931" />
            <rect width="36" height="4" y="4" fill="#F4F5F8" />
            <rect width="36" height="8" y="8" fill="#2D2A4A" />
            <rect width="36" height="4" y="16" fill="#F4F5F8" />
            <rect width="36" height="4" y="20" fill="#A51931" />
          </>
        );

      case 'ID': // Indonesia
        return (
          <>
            <rect width="36" height="12" y="0" fill="#FF0000" />
            <rect width="36" height="12" y="12" fill="#FFFFFF" />
          </>
        );

      default:
        return (
          <>
            <rect width="36" height="24" fill="#1E1B2E" />
            <rect width="36" height="8" y="8" fill="#E50935" />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 36 24"
      role="img"
      aria-label={label}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      {renderFlagContent()}
    </svg>
  );
};
