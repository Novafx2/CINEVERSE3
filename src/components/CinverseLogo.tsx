import React from 'react';
import { useTheme } from '../context/ThemeContext';

export type CinverseLogoVariant = 'auto' | 'light' | 'dark' | 'emblem';

interface CinverseLogoProps {
  /** 'auto' switches dynamically between light and dark wordmark assets using active theme. */
  variant?: CinverseLogoVariant;
  className?: string;
  alt?: string;
  loading?: 'eager' | 'lazy';
  decoding?: 'sync' | 'async' | 'auto';
}

const LOGO_ASSETS = {
  light: {
    src: '/assets/brand/cineverse-logo-light.png',
    width: 989,
    height: 222
  },
  dark: {
    src: '/assets/brand/cineverse-logo-dark.png',
    width: 955,
    height: 236
  },
  emblem: {
    src: '/assets/brand/cineverse-emblem.png',
    width: 267,
    height: 256
  }
} as const;

export const CinverseLogo: React.FC<CinverseLogoProps> = ({
  variant = 'auto',
  className = 'h-8 sm:h-9 w-auto',
  alt = 'CINEVERSE',
  loading = 'eager',
  decoding = 'async'
}) => {
  const { theme } = useTheme();
  const resolvedKey: 'light' | 'dark' | 'emblem' =
    variant === 'auto' ? (theme === 'light' ? 'light' : 'dark') : variant;

  const asset = LOGO_ASSETS[resolvedKey];

  return (
    <img
      src={asset.src}
      alt={alt}
      width={asset.width}
      height={asset.height}
      loading={loading}
      decoding={decoding}
      draggable={false}
      className={`object-contain select-none shrink-0 ${className}`}
    />
  );
};
