import { MovieItem } from '../types/movie';

export type HeroGenreArchetype =
  | 'action'
  | 'scifi'
  | 'horror'
  | 'romance'
  | 'fantasy'
  | 'thriller'
  | 'comedy'
  | 'drama';

export interface ArtworkMood {
  primaryHue: 'red' | 'blue' | 'cyan' | 'purple' | 'green' | 'amber' | 'rose' | 'neutral';
  isWarm: boolean;
  brightness: number;
}

export interface HeroTheme {
  archetype: HeroGenreArchetype;
  label: string;
  fontFamily: string;
  fontClass: string;
  letterSpacing: string;
  textTransform: 'uppercase' | 'none';
  fontWeight: string;
  line1Color: string;
  line2Color: string;
  line2Glow: string;
  kickerText: string;
  badgeBg: string;
  badgeBorder: string;
  badgeShadow: string;
  badgeIconColor: string;
  primaryButtonGradient: string;
  primaryButtonBorder: string;
  primaryButtonShadow: string;
  nebulaLeft: string;
  nebulaRight: string;
  nebulaCenter: string;
  activeIndicatorGradient: string;
  activeIndicatorShadow: string;
  vignetteTint: string;
  cardAccentBorder: string;
  scrimStrong: boolean;
}

const THEME_PROFILES: Record<HeroGenreArchetype, HeroTheme> = {
  action: {
    archetype: 'action',
    label: 'Action & High Stakes',
    fontFamily: "'Oswald', 'Bebas Neue', Impact, sans-serif",
    fontClass: "font-['Oswald','Bebas_Neue',sans-serif]",
    letterSpacing: '0.025em',
    textTransform: 'none',
    fontWeight: '800',
    line1Color: '#FFFFFF',
    line2Color: '#F87171',
    line2Glow: '0 0 34px rgba(239, 68, 68, 0.72)',
    kickerText: 'Featured Action Premiere',
    badgeBg: 'bg-[#7F1D1D]/75',
    badgeBorder: 'border-[#EF4444]/60',
    badgeShadow: '0 0 18px rgba(239, 68, 68, 0.45)',
    badgeIconColor: 'text-red-400 fill-red-400',
    primaryButtonGradient: 'bg-gradient-to-r from-[#DC2626] via-[#B91C1C] to-[#991B1B]',
    primaryButtonBorder: 'border-[#F87171]/55',
    primaryButtonShadow: '0 0 32px rgba(220, 38, 38, 0.72), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
    nebulaLeft: 'rgba(220, 38, 38, 0.42)',
    nebulaRight: 'rgba(249, 115, 22, 0.32)',
    nebulaCenter: 'rgba(185, 28, 28, 0.28)',
    activeIndicatorGradient: 'bg-gradient-to-r from-[#DC2626] to-[#F97316]',
    activeIndicatorShadow: '0 0 14px rgba(239, 68, 68, 0.85)',
    vignetteTint: 'rgba(30, 8, 12, 0.55)',
    cardAccentBorder: 'rgba(239, 68, 68, 0.45)',
    scrimStrong: false
  },
  scifi: {
    archetype: 'scifi',
    label: 'Sci-Fi & Cyber Universe',
    fontFamily: "'Orbitron', 'Plus Jakarta Sans', sans-serif",
    fontClass: "font-['Orbitron',sans-serif]",
    letterSpacing: '0.05em',
    textTransform: 'none',
    fontWeight: '800',
    line1Color: '#FFFFFF',
    line2Color: '#38BDF8',
    line2Glow: '0 0 34px rgba(6, 182, 212, 0.78)',
    kickerText: 'Featured Sci-Fi Vision',
    badgeBg: 'bg-[#083344]/80',
    badgeBorder: 'border-[#06B6D4]/65',
    badgeShadow: '0 0 20px rgba(6, 182, 212, 0.45)',
    badgeIconColor: 'text-cyan-300 fill-cyan-300',
    primaryButtonGradient: 'bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#06B6D4]',
    primaryButtonBorder: 'border-[#38BDF8]/60',
    primaryButtonShadow: '0 0 32px rgba(14, 165, 233, 0.7), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
    nebulaLeft: 'rgba(14, 165, 233, 0.40)',
    nebulaRight: 'rgba(6, 182, 212, 0.38)',
    nebulaCenter: 'rgba(59, 130, 246, 0.30)',
    activeIndicatorGradient: 'bg-gradient-to-r from-[#0284C7] to-[#06B6D4]',
    activeIndicatorShadow: '0 0 14px rgba(6, 182, 212, 0.9)',
    vignetteTint: 'rgba(4, 16, 30, 0.55)',
    cardAccentBorder: 'rgba(6, 182, 212, 0.45)',
    scrimStrong: false
  },
  horror: {
    archetype: 'horror',
    label: 'Horror & Paranormal Dread',
    fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif",
    fontClass: "font-['Cinzel',serif]",
    letterSpacing: '0.065em',
    textTransform: 'none',
    fontWeight: '900',
    line1Color: '#F8FAFC',
    line2Color: '#FB7185',
    line2Glow: '0 0 38px rgba(225, 29, 72, 0.85)',
    kickerText: 'Featured Supernatural Horror',
    badgeBg: 'bg-[#4C0519]/85',
    badgeBorder: 'border-[#E11D48]/70',
    badgeShadow: '0 0 20px rgba(225, 29, 72, 0.5)',
    badgeIconColor: 'text-rose-400 fill-rose-400',
    primaryButtonGradient: 'bg-gradient-to-r from-[#881337] via-[#9F1239] to-[#BE123C]',
    primaryButtonBorder: 'border-[#FB7185]/50',
    primaryButtonShadow: '0 0 32px rgba(159, 18, 57, 0.75), inset 0 1px 1px rgba(255, 255, 255, 0.35)',
    nebulaLeft: 'rgba(136, 19, 55, 0.50)',
    nebulaRight: 'rgba(23, 23, 23, 0.55)',
    nebulaCenter: 'rgba(76, 5, 25, 0.42)',
    activeIndicatorGradient: 'bg-gradient-to-r from-[#881337] to-[#E11D48]',
    activeIndicatorShadow: '0 0 14px rgba(225, 29, 72, 0.9)',
    vignetteTint: 'rgba(28, 4, 10, 0.65)',
    cardAccentBorder: 'rgba(225, 29, 72, 0.5)',
    scrimStrong: false
  },
  romance: {
    archetype: 'romance',
    label: 'Romance & Heartfelt Cinema',
    fontFamily: "'Playfair Display', 'Cormorant Garamond', Georgia, serif",
    fontClass: "font-['Playfair_Display',Georgia,serif]",
    letterSpacing: '0.015em',
    textTransform: 'none',
    fontWeight: '700',
    line1Color: '#FFF1F2',
    line2Color: '#FDA4AF',
    line2Glow: '0 0 32px rgba(251, 113, 133, 0.7)',
    kickerText: 'Featured Romantic Spotlight',
    badgeBg: 'bg-[#4C0519]/65',
    badgeBorder: 'border-[#FB7185]/55',
    badgeShadow: '0 0 18px rgba(251, 113, 133, 0.38)',
    badgeIconColor: 'text-rose-300 fill-rose-300',
    primaryButtonGradient: 'bg-gradient-to-r from-[#BE123C] via-[#E11D48] to-[#FB7185]',
    primaryButtonBorder: 'border-[#FDA4AF]/55',
    primaryButtonShadow: '0 0 30px rgba(225, 29, 72, 0.6), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
    nebulaLeft: 'rgba(225, 29, 72, 0.32)',
    nebulaRight: 'rgba(251, 113, 133, 0.28)',
    nebulaCenter: 'rgba(253, 164, 175, 0.22)',
    activeIndicatorGradient: 'bg-gradient-to-r from-[#E11D48] to-[#FB7185]',
    activeIndicatorShadow: '0 0 14px rgba(251, 113, 133, 0.85)',
    vignetteTint: 'rgba(24, 6, 12, 0.55)',
    cardAccentBorder: 'rgba(251, 113, 133, 0.45)',
    scrimStrong: false
  },
  fantasy: {
    archetype: 'fantasy',
    label: 'Epic Fantasy & Myth',
    fontFamily: "'Cinzel', 'Playfair Display', serif",
    fontClass: "font-['Cinzel',serif]",
    letterSpacing: '0.04em',
    textTransform: 'none',
    fontWeight: '800',
    line1Color: '#FFFFFF',
    line2Color: '#D8B4FE',
    line2Glow: '0 0 36px rgba(192, 132, 252, 0.75)',
    kickerText: 'Featured Mythic Fantasy',
    badgeBg: 'bg-[#3B0764]/75',
    badgeBorder: 'border-[#A855F7]/65',
    badgeShadow: '0 0 20px rgba(168, 85, 247, 0.45)',
    badgeIconColor: 'text-amber-300 fill-amber-300',
    primaryButtonGradient: 'bg-gradient-to-r from-[#6B21A8] via-[#7E22CE] to-[#A855F7]',
    primaryButtonBorder: 'border-[#C084FC]/55',
    primaryButtonShadow: '0 0 32px rgba(126, 34, 206, 0.7), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
    nebulaLeft: 'rgba(126, 34, 206, 0.44)',
    nebulaRight: 'rgba(234, 179, 8, 0.28)',
    nebulaCenter: 'rgba(168, 85, 247, 0.35)',
    activeIndicatorGradient: 'bg-gradient-to-r from-[#7E22CE] to-[#FBBF24]',
    activeIndicatorShadow: '0 0 14px rgba(168, 85, 247, 0.85)',
    vignetteTint: 'rgba(20, 6, 34, 0.55)',
    cardAccentBorder: 'rgba(168, 85, 247, 0.45)',
    scrimStrong: false
  },
  thriller: {
    archetype: 'thriller',
    label: 'Mystery & Dark Suspense',
    fontFamily: "'Syne', 'Plus Jakarta Sans', sans-serif",
    fontClass: "font-['Syne',sans-serif]",
    letterSpacing: '0.025em',
    textTransform: 'none',
    fontWeight: '800',
    line1Color: '#F0FDF4',
    line2Color: '#34D399',
    line2Glow: '0 0 34px rgba(52, 211, 153, 0.72)',
    kickerText: 'Featured Edge Thriller',
    badgeBg: 'bg-[#064E3B]/75',
    badgeBorder: 'border-[#10B981]/65',
    badgeShadow: '0 0 18px rgba(16, 185, 129, 0.4)',
    badgeIconColor: 'text-emerald-300 fill-emerald-300',
    primaryButtonGradient: 'bg-gradient-to-r from-[#065F46] via-[#059669] to-[#10B981]',
    primaryButtonBorder: 'border-[#6EE7B7]/55',
    primaryButtonShadow: '0 0 30px rgba(5, 150, 105, 0.68), inset 0 1px 1px rgba(255, 255, 255, 0.4)',
    nebulaLeft: 'rgba(5, 150, 105, 0.35)',
    nebulaRight: 'rgba(14, 165, 233, 0.28)',
    nebulaCenter: 'rgba(16, 185, 129, 0.28)',
    activeIndicatorGradient: 'bg-gradient-to-r from-[#059669] to-[#34D399]',
    activeIndicatorShadow: '0 0 14px rgba(52, 211, 153, 0.85)',
    vignetteTint: 'rgba(4, 22, 16, 0.55)',
    cardAccentBorder: 'rgba(16, 185, 129, 0.45)',
    scrimStrong: false
  },
  comedy: {
    archetype: 'comedy',
    label: 'Comedy & Crowd Favorites',
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    fontClass: "font-['Plus_Jakarta_Sans',sans-serif]",
    letterSpacing: '-0.015em',
    textTransform: 'none',
    fontWeight: '800',
    line1Color: '#FFFBEB',
    line2Color: '#FCD34D',
    line2Glow: '0 0 34px rgba(251, 191, 36, 0.75)',
    kickerText: 'Featured Comedy Showcase',
    badgeBg: 'bg-[#78350F]/75',
    badgeBorder: 'border-[#F59E0B]/65',
    badgeShadow: '0 0 18px rgba(245, 158, 11, 0.4)',
    badgeIconColor: 'text-amber-300 fill-amber-300',
    primaryButtonGradient: 'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FBBF24]',
    primaryButtonBorder: 'border-[#FDE68A]/55',
    primaryButtonShadow: '0 0 30px rgba(245, 158, 11, 0.68), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
    nebulaLeft: 'rgba(245, 158, 11, 0.35)',
    nebulaRight: 'rgba(244, 63, 94, 0.28)',
    nebulaCenter: 'rgba(251, 191, 36, 0.26)',
    activeIndicatorGradient: 'bg-gradient-to-r from-[#D97706] to-[#FBBF24]',
    activeIndicatorShadow: '0 0 14px rgba(251, 191, 36, 0.9)',
    vignetteTint: 'rgba(28, 16, 4, 0.55)',
    cardAccentBorder: 'rgba(245, 158, 11, 0.45)',
    scrimStrong: false
  },
  drama: {
    archetype: 'drama',
    label: 'Prestige Drama & Cinema',
    fontFamily: "'Bebas Neue', 'Oswald', 'Arial Narrow', Impact, sans-serif",
    fontClass: "font-cinema",
    letterSpacing: '0.03em',
    textTransform: 'none',
    fontWeight: '700',
    line1Color: '#FFFFFF',
    line2Color: '#E879F9',
    line2Glow: '0 0 34px rgba(217, 70, 239, 0.65)',
    kickerText: 'Featured Premiere',
    badgeBg: 'bg-[#581C87]/65',
    badgeBorder: 'border-[#8B5CF6]/50',
    badgeShadow: '0 0 16px rgba(139, 92, 246, 0.35)',
    badgeIconColor: 'text-amber-400 fill-amber-400',
    primaryButtonGradient: 'bg-gradient-to-r from-[#6366F1] via-[#7C3AED] to-[#A855F7]',
    primaryButtonBorder: 'border-[#C084FC]/50',
    primaryButtonShadow: '0 0 28px rgba(124, 58, 237, 0.65), inset 0 1px 1px rgba(255, 255, 255, 0.4)',
    nebulaLeft: 'rgba(139, 92, 246, 0.45)',
    nebulaRight: 'rgba(59, 130, 246, 0.45)',
    nebulaCenter: 'rgba(217, 70, 239, 0.40)',
    activeIndicatorGradient: 'bg-gradient-to-r from-[#7C3AED] to-[#D946EF]',
    activeIndicatorShadow: '0 0 12px rgba(168, 85, 247, 0.85)',
    vignetteTint: 'rgba(14, 10, 28, 0.55)',
    cardAccentBorder: 'rgba(139, 92, 246, 0.45)',
    scrimStrong: false
  }
};

const GENRE_KEYWORD_MAP: Record<string, HeroGenreArchetype> = {
  horror: 'horror',
  ghost: 'horror',
  paranormal: 'horror',
  slasher: 'horror',
  haunted: 'horror',
  supernatural: 'horror',
  terror: 'horror',
  creepy: 'horror',

  'sci-fi': 'scifi',
  scifi: 'scifi',
  'science fiction': 'scifi',
  cyberpunk: 'scifi',
  space: 'scifi',
  futuristic: 'scifi',
  robot: 'scifi',
  alien: 'scifi',
  cyber: 'scifi',

  action: 'action',
  'martial arts': 'action',
  combat: 'action',
  war: 'action',
  adventure: 'action',
  spy: 'action',
  superhero: 'action',
  military: 'action',

  romance: 'romance',
  romantic: 'romance',
  love: 'romance',
  melodrama: 'romance',

  fantasy: 'fantasy',
  'dark fantasy': 'fantasy',
  mythology: 'fantasy',
  mythic: 'fantasy',
  magic: 'fantasy',
  folklore: 'fantasy',

  thriller: 'thriller',
  suspense: 'thriller',
  psychological: 'thriller',
  mystery: 'thriller',
  crime: 'thriller',
  heist: 'thriller',
  detective: 'thriller',
  noir: 'thriller',

  comedy: 'comedy',
  sitcom: 'comedy',
  humor: 'comedy',
  family: 'comedy',
  animation: 'comedy',
  cartoon: 'comedy'
};

interface HueAdaptivePalette {
  line2Color: string;
  line2Glow: string;
  left: string;
  right: string;
  center: string;
  buttonGradient?: string;
  buttonBorder?: string;
  buttonShadow?: string;
  indicatorGradient?: string;
  indicatorShadow?: string;
}

const HUE_ADAPTIVE_PALETTES: Record<Exclude<ArtworkMood['primaryHue'], 'neutral'>, HueAdaptivePalette> = {
  cyan: {
    line2Color: '#38BDF8',
    line2Glow: '0 0 34px rgba(6, 182, 212, 0.78)',
    left: 'rgba(6, 182, 212, 0.40)',
    right: 'rgba(59, 130, 246, 0.35)',
    center: 'rgba(14, 165, 233, 0.30)',
    buttonGradient: 'bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#06B6D4]',
    buttonBorder: 'border-[#38BDF8]/60',
    buttonShadow: '0 0 32px rgba(14, 165, 233, 0.68), inset 0 1px 1px rgba(255, 255, 255, 0.42)',
    indicatorGradient: 'bg-gradient-to-r from-[#0284C7] to-[#22D3EE]',
    indicatorShadow: '0 0 14px rgba(34, 211, 238, 0.88)'
  },
  blue: {
    line2Color: '#60A5FA',
    line2Glow: '0 0 34px rgba(59, 130, 246, 0.78)',
    left: 'rgba(37, 99, 235, 0.40)',
    right: 'rgba(6, 182, 212, 0.35)',
    center: 'rgba(99, 102, 241, 0.30)',
    buttonGradient: 'bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0EA5E9]',
    buttonBorder: 'border-[#60A5FA]/60',
    buttonShadow: '0 0 32px rgba(37, 99, 235, 0.68), inset 0 1px 1px rgba(255, 255, 255, 0.42)',
    indicatorGradient: 'bg-gradient-to-r from-[#2563EB] to-[#38BDF8]',
    indicatorShadow: '0 0 14px rgba(59, 130, 246, 0.88)'
  },
  red: {
    line2Color: '#F87171',
    line2Glow: '0 0 36px rgba(239, 68, 68, 0.78)',
    left: 'rgba(220, 38, 38, 0.42)',
    right: 'rgba(249, 115, 22, 0.32)',
    center: 'rgba(185, 28, 28, 0.28)'
  },
  purple: {
    line2Color: '#D8B4FE',
    line2Glow: '0 0 36px rgba(192, 132, 252, 0.78)',
    left: 'rgba(139, 92, 246, 0.44)',
    right: 'rgba(217, 70, 239, 0.36)',
    center: 'rgba(126, 34, 206, 0.32)',
    buttonGradient: 'bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#A855F7]',
    buttonBorder: 'border-[#C084FC]/55',
    buttonShadow: '0 0 32px rgba(124, 58, 237, 0.68), inset 0 1px 1px rgba(255, 255, 255, 0.42)',
    indicatorGradient: 'bg-gradient-to-r from-[#7C3AED] to-[#D946EF]',
    indicatorShadow: '0 0 14px rgba(192, 132, 252, 0.88)'
  },
  green: {
    line2Color: '#6EE7B7',
    line2Glow: '0 0 34px rgba(16, 185, 129, 0.75)',
    left: 'rgba(5, 150, 105, 0.38)',
    right: 'rgba(16, 185, 129, 0.32)',
    center: 'rgba(14, 165, 233, 0.26)',
    buttonGradient: 'bg-gradient-to-r from-[#047857] via-[#059669] to-[#10B981]',
    buttonBorder: 'border-[#6EE7B7]/55',
    buttonShadow: '0 0 30px rgba(5, 150, 105, 0.65), inset 0 1px 1px rgba(255, 255, 255, 0.40)',
    indicatorGradient: 'bg-gradient-to-r from-[#059669] to-[#34D399]',
    indicatorShadow: '0 0 14px rgba(52, 211, 153, 0.85)'
  },
  amber: {
    line2Color: '#FCD34D',
    line2Glow: '0 0 34px rgba(245, 158, 11, 0.78)',
    left: 'rgba(245, 158, 11, 0.38)',
    right: 'rgba(234, 179, 8, 0.32)',
    center: 'rgba(249, 115, 22, 0.28)',
    buttonGradient: 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#F59E0B]',
    buttonBorder: 'border-[#FDE68A]/55',
    buttonShadow: '0 0 30px rgba(217, 119, 6, 0.68), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
    indicatorGradient: 'bg-gradient-to-r from-[#D97706] to-[#FBBF24]',
    indicatorShadow: '0 0 14px rgba(251, 191, 36, 0.9)'
  },
  rose: {
    line2Color: '#FDA4AF',
    line2Glow: '0 0 34px rgba(251, 113, 133, 0.75)',
    left: 'rgba(225, 29, 72, 0.36)',
    right: 'rgba(251, 113, 133, 0.30)',
    center: 'rgba(253, 164, 175, 0.24)',
    buttonGradient: 'bg-gradient-to-r from-[#BE123C] via-[#E11D48] to-[#FB7185]',
    buttonBorder: 'border-[#FDA4AF]/55',
    buttonShadow: '0 0 30px rgba(225, 29, 72, 0.62), inset 0 1px 1px rgba(255, 255, 255, 0.45)',
    indicatorGradient: 'bg-gradient-to-r from-[#E11D48] to-[#FB7185]',
    indicatorShadow: '0 0 14px rgba(251, 113, 133, 0.85)'
  }
};

export function detectHeroTheme(
  movie: MovieItem | null | undefined,
  artworkMood?: ArtworkMood | null
): HeroTheme {
  if (!movie) return THEME_PROFILES.drama;

  const rawGenres = (movie.genres || []).map((g) => g.toLowerCase().trim());
  const titleLower = (movie.title || '').toLowerCase();
  const synopsisLower = (movie.synopsis || '').toLowerCase();

  let matchedArchetype: HeroGenreArchetype | null = null;

  // 1. Direct genre matching (handles multi-genre inputs like "Action, Sci-Fi")
  for (const g of rawGenres) {
    if (GENRE_KEYWORD_MAP[g]) {
      matchedArchetype = GENRE_KEYWORD_MAP[g];
      break;
    }
    for (const [kw, arch] of Object.entries(GENRE_KEYWORD_MAP)) {
      if (g.includes(kw)) {
        matchedArchetype = arch;
        break;
      }
    }
    if (matchedArchetype) break;
  }

  // 2. Keyword matching in title and synopsis if no direct genre hit
  if (!matchedArchetype) {
    for (const [kw, arch] of Object.entries(GENRE_KEYWORD_MAP)) {
      if (titleLower.includes(kw) || synopsisLower.includes(kw)) {
        matchedArchetype = arch;
        break;
      }
    }
  }

  // 3. Artwork mood fallback if no genre matched
  if (!matchedArchetype && artworkMood) {
    if (artworkMood.primaryHue === 'cyan' || artworkMood.primaryHue === 'blue') matchedArchetype = 'scifi';
    else if (artworkMood.primaryHue === 'red') matchedArchetype = 'action';
    else if (artworkMood.primaryHue === 'purple') matchedArchetype = 'fantasy';
    else if (artworkMood.primaryHue === 'green') matchedArchetype = 'thriller';
    else if (artworkMood.primaryHue === 'rose') matchedArchetype = 'romance';
    else if (artworkMood.primaryHue === 'amber') matchedArchetype = 'comedy';
  }

  if (!matchedArchetype) matchedArchetype = 'drama';

  const baseTheme = THEME_PROFILES[matchedArchetype];
  const scrimStrong = Boolean(artworkMood && artworkMood.brightness > 130);

  if (artworkMood && artworkMood.primaryHue !== 'neutral') {
    const tuned = HUE_ADAPTIVE_PALETTES[artworkMood.primaryHue];
    if (tuned) {
      // Genres like Horror preserve crimson signature; Action/Drama/Fantasy adapt accent hue to artwork
      const preserveGenreSignature = matchedArchetype === 'horror';
      const adaptTextAndControls =
        !preserveGenreSignature &&
        (matchedArchetype === 'action' ||
          matchedArchetype === 'drama' ||
          (matchedArchetype === 'fantasy' && artworkMood.primaryHue === 'amber') ||
          (matchedArchetype === 'romance' && artworkMood.primaryHue === 'amber') ||
          (matchedArchetype === 'scifi' && (artworkMood.primaryHue === 'blue' || artworkMood.primaryHue === 'purple')));

      return {
        ...baseTheme,
        nebulaLeft: tuned.left,
        nebulaRight: tuned.right,
        nebulaCenter: tuned.center,
        scrimStrong,
        ...(adaptTextAndControls
          ? {
              line2Color: tuned.line2Color,
              line2Glow: tuned.line2Glow,
              ...(tuned.buttonGradient ? { primaryButtonGradient: tuned.buttonGradient } : {}),
              ...(tuned.buttonBorder ? { primaryButtonBorder: tuned.buttonBorder } : {}),
              ...(tuned.buttonShadow ? { primaryButtonShadow: tuned.buttonShadow } : {}),
              ...(tuned.indicatorGradient ? { activeIndicatorGradient: tuned.indicatorGradient } : {}),
              ...(tuned.indicatorShadow ? { activeIndicatorShadow: tuned.indicatorShadow } : {})
            }
          : {})
      };
    }
  }

  return {
    ...baseTheme,
    scrimStrong
  };
}

export function extractArtworkMood(img: HTMLImageElement): ArtworkMood | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 24, 24);
    const imgData = ctx.getImageData(0, 0, 24, 24).data;

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let totalLumSum = 0;
    let totalCount = 0;
    let chromaticCount = 0;

    for (let i = 0; i < imgData.length; i += 4) {
      const r = imgData[i];
      const g = imgData[i + 1];
      const b = imgData[i + 2];
      const a = imgData[i + 3];
      if (a < 140) continue;

      totalLumSum += r * 0.299 + g * 0.587 + b * 0.114;
      totalCount++;

      // Ignore pure shadows and blown-out highlights to capture chromatic accents
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max < 35 || min > 235 || max - min < 18) continue;

      rSum += r;
      gSum += g;
      bSum += b;
      chromaticCount++;
    }

    const avgBrightness = totalCount > 0 ? totalLumSum / totalCount : 60;
    if (chromaticCount === 0) {
      return { primaryHue: 'neutral', isWarm: false, brightness: avgBrightness };
    }

    const r = rSum / chromaticCount;
    const g = gSum / chromaticCount;
    const b = bSum / chromaticCount;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    let hue = 0;

    if (delta > 0) {
      if (max === r) hue = ((g - b) / delta) % 6;
      else if (max === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue = Math.round(hue * 60);
      if (hue < 0) hue += 360;
    }

    let primaryHue: ArtworkMood['primaryHue'] = 'neutral';
    if (hue >= 345 || hue < 15) primaryHue = 'red';
    else if (hue >= 15 && hue < 48) primaryHue = 'amber';
    else if (hue >= 48 && hue < 165) primaryHue = 'green';
    else if (hue >= 165 && hue < 205) primaryHue = 'cyan';
    else if (hue >= 205 && hue < 265) primaryHue = 'blue';
    else if (hue >= 265 && hue < 315) primaryHue = 'purple';
    else if (hue >= 315 && hue < 345) primaryHue = 'rose';

    const isWarm = primaryHue === 'red' || primaryHue === 'amber' || primaryHue === 'rose';

    return { primaryHue, isWarm, brightness: avgBrightness };
  } catch {
    return null;
  }
}

const artworkMoodCache = new Map<string, ArtworkMood>();

/**
 * Safely analyzes banner artwork mood via an offscreen CORS-anonymous image
 * so visible banner images never fail to load if an external server omits CORS headers.
 */
export function analyzeImageArtworkMood(imageUrl: string): Promise<ArtworkMood | null> {
  if (!imageUrl || typeof window === 'undefined') return Promise.resolve(null);
  const cached = artworkMoodCache.get(imageUrl);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const mood = extractArtworkMood(img);
      if (mood) {
        artworkMoodCache.set(imageUrl, mood);
      }
      resolve(mood);
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}
