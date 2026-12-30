import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useMembership } from '../context/MembershipContext';
import type { BasicBadgeStyle } from '../types/membership';

interface CineverseBasicBadgeProps {
  styleVariant?: BasicBadgeStyle;
  glow?: boolean;
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  forceLightMode?: boolean;
  className?: string;
}

/**
 * Pure visual CINEVERSE PREMIUM member badge.
 * Never grants entitlement on its own — callers must check server-verified membership status.
 */
export const CineverseBasicBadge: React.FC<CineverseBasicBadgeProps> = ({
  styleVariant = 'purple_glow',
  glow = true,
  label = 'PREMIUM',
  size = 'sm',
  forceLightMode,
  className = ''
}) => {
  const { theme } = useTheme();
  const isLight = forceLightMode !== undefined ? forceLightMode : theme === 'light';

  const sizeClass =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[9.5px] gap-1 rounded-md'
      : size === 'md'
        ? 'px-3 py-1.5 text-[11px] gap-1.5 rounded-xl'
        : 'px-2 py-0.5 text-[10px] gap-1 rounded-lg';

  const iconClass =
    size === 'xs' ? 'w-2.5 h-2.5 shrink-0' : size === 'md' ? 'w-3.5 h-3.5 shrink-0' : 'w-3 h-3 shrink-0';

  let paletteClass = '';
  if (styleVariant === 'gold_standard') {
    paletteClass = isLight
      ? 'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#B45309] border-[#D97706]/40 text-white'
      : 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#78350F] border-amber-400/50 text-amber-100';
  } else if (styleVariant === 'diamond_premium') {
    paletteClass = isLight
      ? 'bg-gradient-to-r from-[#5B21B6] via-[#7C3AED] to-[#4C1D95] border-[#8B5CF6]/45 text-white'
      : 'bg-gradient-to-r from-[#3B0764] via-[#581C87] to-[#1E1B4B] border-[#C084FC]/60 text-white shadow-[0_0_15px_rgba(192,132,252,0.4)]';
  } else if (styleVariant === 'obsidian_crown') {
    paletteClass = isLight
      ? 'bg-gradient-to-r from-[#1F1A2E] via-[#2D2246] to-[#1A1625] border-[#7C3AED]/45 text-[#EDE9FE]'
      : 'bg-gradient-to-r from-[#171224] via-[#241A3B] to-[#110D1C] border-[#A78BFA]/50 text-white';
  } else if (styleVariant === 'minimal_pill') {
    paletteClass = isLight
      ? 'bg-[#F3EEFE] border-[#7C3AED]/35 text-[#5B21B6]'
      : 'bg-[#7C3AED]/20 border-[#A78BFA]/40 text-[#DDD6FE]';
  } else {
    paletteClass = isLight
      ? 'bg-gradient-to-r from-[#6D28D9] via-[#7C3AED] to-[#9333EA] border-[#6D28D9]/25 text-white'
      : 'bg-gradient-to-r from-[#6D28D9]/95 via-[#7C3AED]/95 to-[#9333EA]/95 border-[#C4B5FD]/35 text-white';
  }

  const glowClass = glow
    ? styleVariant === 'gold_standard'
      ? 'shadow-[0_2px_14px_-2px_rgba(245,158,11,0.55)]'
      : styleVariant === 'diamond_premium'
        ? 'shadow-[0_2px_16px_-2px_rgba(192,132,252,0.7)]'
        : styleVariant === 'minimal_pill'
          ? isLight
            ? 'shadow-[0_2px_10px_-3px_rgba(124,58,237,0.3)]'
            : 'shadow-[0_2px_12px_-3px_rgba(139,92,246,0.45)]'
          : isLight
            ? 'shadow-[0_4px_14px_-4px_rgba(124,58,237,0.42)]'
            : 'shadow-[0_4px_18px_-4px_rgba(139,92,246,0.68)]'
    : '';

  const rawLabel = (label || 'PREMIUM').trim().slice(0, 20);
  const safeLabel = !rawLabel || rawLabel.toUpperCase() === 'BASIC' ? 'PREMIUM' : rawLabel;

  return (
    <span
      data-testid="cineverse-basic-member-badge"
      title={`CINEVERSE ${safeLabel} Member`}
      className={`inline-flex items-center font-extrabold uppercase tracking-[0.06em] border whitespace-nowrap shrink-0 leading-none select-none transition-shadow ${sizeClass} ${paletteClass} ${glowClass} ${className}`}
    >
      {styleVariant === 'minimal_pill' ? (
        <Sparkles className={iconClass} />
      ) : (
        <Crown className={iconClass} />
      )}
      <span>{safeLabel}</span>
    </span>
  );
};

interface VerifiedBasicBadgeProps {
  uid?: string | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

/**
 * Renders the CINEVERSE PREMIUM badge ONLY when:
 * 1. Global Admin badge visibility is enabled, AND
 * 2. The user has an active or cancelled-but-paid-through verified Premium record.
 */
export const VerifiedBasicBadge: React.FC<VerifiedBasicBadgeProps> = ({
  uid,
  size = 'xs',
  className = ''
}) => {
  const { config, membership, publicBadges, isUserBasicBadgeActive } = useMembership();
  const { firebaseUser } = useAuth();
  if (!isUserBasicBadgeActive(uid)) return null;

  const isCurrentUser = Boolean(uid && firebaseUser?.uid === uid && membership.verifiedByServer);
  const publicRecord = uid ? publicBadges[uid] : undefined;

  const effectiveTier = isCurrentUser
    ? membership.tier
    : publicRecord?.tier || 'premium';

  const resolvedStyle: BasicBadgeStyle =
    publicRecord?.badgeStyle ||
    (effectiveTier === 'standard'
      ? 'gold_standard'
      : config.badgeStyle === 'purple_glow'
        ? 'diamond_premium'
        : config.badgeStyle);

  const resolvedLabel =
    publicRecord?.badgeLabel ||
    (effectiveTier === 'standard' ? 'STANDARD' : config.badgeLabel || 'PREMIUM');

  return (
    <CineverseBasicBadge
      styleVariant={resolvedStyle}
      glow={publicRecord?.badgeGlow ?? config.badgeGlow}
      label={resolvedLabel}
      size={size}
      className={className}
    />
  );
};
