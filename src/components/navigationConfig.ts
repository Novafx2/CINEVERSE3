import React from 'react';
import {
  Bookmark,
  Compass,
  Film,
  Globe,
  Home,
  Play,
  Radio,
  Settings,
  ShieldAlert,
  Tv,
  Tv2
} from 'lucide-react';

export interface NavEntry {
  id: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  action?: 'tab' | 'country-modal';
}

export const PRIMARY_NAV_ITEMS: ReadonlyArray<NavEntry> = [
  { id: 'home', href: '/', label: 'Home', icon: Home },
  { id: 'movies', href: '/movies', label: 'Movies', icon: Film },
  { id: 'tv', href: '/tv-series', label: 'TV Series', icon: Tv },
  { id: 'web-series', href: '/tv-series?view=web-series', label: 'Web Series', icon: Play },
  { id: 'categories', href: '/categories', label: 'Browse', icon: Compass },
  { id: 'after-dark', href: '/after-dark', label: 'After Dark 18+', icon: ShieldAlert },
  { id: 'worldwide', href: '/world-cinema', label: 'Worldwide Cinema', icon: Globe, action: 'country-modal' },
  { id: 'watchlist', href: '/watchlist', label: 'Watchlist', icon: Bookmark }
];

export const SECONDARY_NAV_ITEMS: ReadonlyArray<NavEntry> = [
  { id: 'country-tv', href: '/world-cinema', label: 'Country TV', icon: Tv2 },
  { id: 'live-tv', href: '/world-cinema#live', label: 'Live TV', icon: Radio },
  { id: 'profile', href: '/profile', label: 'Settings', icon: Settings }
];

